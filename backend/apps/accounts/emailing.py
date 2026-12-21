import json
import logging
import os
import urllib.error
import urllib.request
from smtplib import SMTPException

from django.conf import settings
from django.core.mail import send_mail

logger = logging.getLogger(__name__)


def _parse_sender(from_email: str) -> tuple[str, str]:
    text = (from_email or "").strip()
    if "<" in text and text.endswith(">"):
        name_part, _, addr_part = text.partition("<")
        return name_part.strip().strip('"') or "AgriNest", addr_part[:-1].strip()
    return "AgriNest", text


def _post_json(url: str, headers: dict[str, str], payload: dict) -> None:
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "User-Agent": "AgriNest/1.0",
            **headers,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=getattr(settings, "EMAIL_TIMEOUT", 10)) as resp:
            if resp.status >= 400:
                raise OSError(f"Email API returned HTTP {resp.status}")
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="ignore")[:300]
        logger.error("Email API HTTP %s: %s", exc.code, body)
        raise OSError(f"Email API rejected request (HTTP {exc.code}).") from exc


def send_account_email(subject: str, message: str, recipient: str) -> None:
    """Send transactional email via HTTPS API (Resend/Brevo) when configured, else Django SMTP/backend."""
    from_email = settings.DEFAULT_FROM_EMAIL
    resend_key = os.getenv("RESEND_API_KEY", "").strip()
    brevo_key = os.getenv("BREVO_API_KEY", "").strip()

    if resend_key:
        _post_json(
            "https://api.resend.com/emails",
            {"Authorization": f"Bearer {resend_key}"},
            {
                "from": from_email,
                "to": [recipient],
                "subject": subject,
                "text": message,
            },
        )
        return

    if brevo_key:
        sender_name, sender_email = _parse_sender(from_email)
        _post_json(
            "https://api.brevo.com/v3/smtp/email",
            {"api-key": brevo_key},
            {
                "sender": {"name": sender_name, "email": sender_email},
                "to": [{"email": recipient}],
                "subject": subject,
                "textContent": message,
            },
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
    except (SMTPException, OSError):
        raise
