import json
import logging
import os
import urllib.error
import urllib.request
from smtplib import SMTPException

from django.conf import settings
from django.core.mail import send_mail

logger = logging.getLogger(__name__)

BREVO_API_URL = "https://api.brevo.com/v3/smtp/email"
RESEND_API_URL = "https://api.resend.com/emails"


class EmailDeliveryError(OSError):
    """Raised when transactional email cannot be delivered."""


class EmailConfigurationError(EmailDeliveryError):
    """Raised when transactional email environment settings are invalid."""


def _clean_secret(value: str) -> str:
    text = (value or "").strip()
    if len(text) >= 2 and text[0] == text[-1] and text[0] in ('"', "'"):
        text = text[1:-1].strip()
    return text


def _redact_secret(text: str, secret: str) -> str:
    sanitized = text or ""
    if secret and len(secret) >= 6:
        sanitized = sanitized.replace(secret, "[REDACTED]")
    return sanitized[:240]


def _parse_sender(from_email: str) -> tuple[str, str]:
    text = _clean_secret(from_email)
    if "<" in text and text.endswith(">"):
        name_part, _, addr_part = text.partition("<")
        return name_part.strip().strip('"') or "AgriNest", addr_part[:-1].strip()
    return "AgriNest", text


def _get_email_keys() -> tuple[str, str]:
    return (
        _clean_secret(os.getenv("RESEND_API_KEY", "")),
        _clean_secret(os.getenv("BREVO_API_KEY", "")),
    )


def get_email_configuration_issues() -> list[tuple[str, str]]:
    """Return non-sensitive (code, message) configuration issues for email delivery."""
    issues: list[tuple[str, str]] = []
    resend_key, brevo_key = _get_email_keys()
    from_email = _clean_secret(getattr(settings, "DEFAULT_FROM_EMAIL", ""))

    if brevo_key:
        if brevo_key.startswith("xsmtpsib-"):
            issues.append((
                "agrinest.E001",
                "BREVO_API_KEY appears to be an SMTP key (xsmtpsib-). Use a REST API key (xkeysib-) from Brevo SMTP & API -> API Keys.",
            ))
        elif not brevo_key.startswith("xkeysib-"):
            issues.append((
                "agrinest.W001",
                "BREVO_API_KEY does not start with the expected 'xkeysib-' prefix.",
            ))
        elif any(ch.isspace() for ch in brevo_key):
            issues.append((
                "agrinest.E002",
                "BREVO_API_KEY contains unexpected whitespace or newlines.",
            ))

    if resend_key:
        if not resend_key.startswith("re_"):
            issues.append((
                "agrinest.W002",
                "RESEND_API_KEY does not start with the expected 're_' prefix.",
            ))
        elif any(ch.isspace() for ch in resend_key):
            issues.append((
                "agrinest.E003",
                "RESEND_API_KEY contains unexpected whitespace or newlines.",
            ))

    if (brevo_key or resend_key) and ("@" not in _parse_sender(from_email)[1]):
        issues.append((
            "agrinest.E004",
            "DEFAULT_FROM_EMAIL must contain a valid sender email address verified with your email provider.",
        ))

    return issues


def _safe_error_summary(raw_body: str, secret: str) -> str:
    redacted = _redact_secret(raw_body, secret)
    try:
        parsed = json.loads(raw_body)
    except (ValueError, TypeError):
        return redacted
    if isinstance(parsed, dict):
        code = _redact_secret(str(parsed.get("code", "")), secret)
        message = _redact_secret(str(parsed.get("message", "")), secret)
        parts = [p for p in (code, message) if p]
        if parts:
            return " - ".join(parts)[:240]
    return redacted


def _post_json(url: str, headers: dict[str, str], payload: dict, provider: str, secret: str) -> None:
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "AgriNest/1.0",
            **headers,
        },
        method="POST",
    )
    timeout = getattr(settings, "EMAIL_TIMEOUT", 10)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status >= 400:
                logger.error("Email provider %s returned HTTP %s", provider, resp.status)
                raise EmailDeliveryError(f"{provider} email API returned HTTP {resp.status}.")
    except urllib.error.HTTPError as exc:
        raw_body = ""
        try:
            raw_body = exc.read().decode("utf-8", errors="ignore")
        except OSError:
            raw_body = ""
        summary = _safe_error_summary(raw_body, secret)
        if exc.code == 401:
            logger.error(
                "Email provider %s authentication failed (HTTP 401): %s. "
                "Verify API key type/value and Authorised IPs settings.",
                provider,
                summary or "unauthorized",
            )
        else:
            logger.error("Email provider %s rejected request (HTTP %s): %s", provider, exc.code, summary)
        raise EmailDeliveryError(f"{provider} email API rejected request (HTTP {exc.code}).") from None
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        logger.error("Email provider %s connection error: %s", provider, type(exc).__name__)
        raise EmailDeliveryError(f"Could not reach {provider} email API.") from None


def send_account_email(subject: str, message: str, recipient: str) -> None:
    """Send transactional email via HTTPS API (Resend/Brevo) when configured, else Django backend."""
    from_email = _clean_secret(getattr(settings, "DEFAULT_FROM_EMAIL", ""))
    resend_key, brevo_key = _get_email_keys()

    if resend_key:
        if any(ch.isspace() for ch in resend_key):
            logger.error("RESEND_API_KEY configuration invalid: contains whitespace")
            raise EmailConfigurationError("RESEND_API_KEY is misconfigured.")
        _, sender_email = _parse_sender(from_email)
        if "@" not in sender_email:
            logger.error("DEFAULT_FROM_EMAIL configuration invalid for Resend")
            raise EmailConfigurationError("DEFAULT_FROM_EMAIL is misconfigured.")
        _post_json(
            RESEND_API_URL,
            {"Authorization": f"Bearer {resend_key}"},
            {
                "from": from_email,
                "to": [recipient],
                "subject": subject,
                "text": message,
            },
            provider="Resend",
            secret=resend_key,
        )
        return

    if brevo_key:
        if brevo_key.startswith("xsmtpsib-"):
            logger.error(
                "BREVO_API_KEY configuration invalid: SMTP key (xsmtpsib-) provided instead of REST API key (xkeysib-)."
            )
            raise EmailConfigurationError("BREVO_API_KEY must be a REST API key (xkeysib-).")
        if any(ch.isspace() for ch in brevo_key):
            logger.error("BREVO_API_KEY configuration invalid: contains whitespace")
            raise EmailConfigurationError("BREVO_API_KEY is misconfigured.")
        sender_name, sender_email = _parse_sender(from_email)
        if "@" not in sender_email:
            logger.error("DEFAULT_FROM_EMAIL configuration invalid for Brevo")
            raise EmailConfigurationError("DEFAULT_FROM_EMAIL is misconfigured.")
        _post_json(
            BREVO_API_URL,
            {"api-key": brevo_key},
            {
                "sender": {"name": sender_name, "email": sender_email},
                "to": [{"email": recipient}],
                "subject": subject,
                "textContent": message,
            },
            provider="Brevo",
            secret=brevo_key,
        )
        return

    try:
        send_mail(
            subject=subject,
            message=message,
            from_email=from_email,
            recipient_list=[recipient],
            fail_silently=False,
        )
    except (SMTPException, OSError) as exc:
        logger.error("SMTP email delivery failed: %s", type(exc).__name__)
        raise EmailDeliveryError("SMTP email delivery failed.") from None
