import base64
import hashlib
import hmac
import json
import re
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from django.conf import settings

_UPI_VPA_RE = re.compile(r"^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}[a-zA-Z0-9.-]{0,62}$")
_MCC_RE = re.compile(r"^\d{4}$")
_PLACEHOLDER_UPI_PREFIXES = frozenset({
    "test",
    "example",
    "demo",
    "fake",
    "dummy",
    "sample",
    "probe",
    "placeholder",
    "merchant",
    "seller",
    "buyer",
    "user",
    "upi",
    "yourname",
    "yourupi",
    "abc",
    "123",
    "1234",
    "12345",
    "123456",
})
_PLACEHOLDER_UPI_EXACT = frozenset({
    "merchant@upi",
    "seller@upi",
    "test@upi",
    "example@upi",
    "demo@upi",
    "fake@upi",
    "probe@upi",
    "user@upi",
    "upi@upi",
    "name@okaxis",
    "username@okicici",
    "yourname@okaxis",
    "agrinest@upi",
})


class PaymentGatewayError(Exception):
    """Raised when Razorpay is not configured or rejects a request."""


def get_razorpay_config():
    key_id = (getattr(settings, "RAZORPAY_KEY_ID", "") or "").strip()
    key_secret = (getattr(settings, "RAZORPAY_KEY_SECRET", "") or "").strip()
    webhook_secret = (getattr(settings, "RAZORPAY_WEBHOOK_SECRET", "") or "").strip()
    return key_id, key_secret, webhook_secret


def is_placeholder_upi_id(upi_id: str) -> bool:
    """Return True if a VPA matches common placeholder or test strings."""
    normalized = (upi_id or "").strip().lower()
    if not normalized or "@" not in normalized:
        return False
    if normalized in _PLACEHOLDER_UPI_EXACT:
        return True
    local, domain = normalized.split("@", 1)
    if local in _PLACEHOLDER_UPI_PREFIXES:
        return True
    if domain in {"example", "test", "invalid", "placeholder"}:
        return True
    return False


def is_valid_upi_id(upi_id: str) -> bool:
    """Return True if upi_id conforms to standard NPCI VPA syntax and is not a placeholder."""
    cleaned = (upi_id or "").strip()
    if not cleaned or not _UPI_VPA_RE.match(cleaned):
        return False
    return not is_placeholder_upi_id(cleaned)


def validate_real_upi_id(raw_vpa: str) -> tuple[bool, str, str]:
    """
    Validate a payee VPA. Returns (ok, normalized_vpa, error_reason).
    Never returns placeholder or malformed VPAs as valid.
    """
    cleaned = (raw_vpa or "").strip().lower()
    if not cleaned:
        return False, "", "UPI ID is missing."
    if not _UPI_VPA_RE.match(cleaned):
        return False, "", "Enter a valid UPI ID (e.g. business@okicici or merchant@ybl)."
    if is_placeholder_upi_id(cleaned):
        return False, "", "Placeholder or test UPI IDs are not permitted. Configure a real active UPI ID."
    return True, cleaned, ""


def get_merchant_category_code() -> str:
    """Return optional 4-digit NPCI MCC only when configured cleanly."""
    raw = (getattr(settings, "MERCHANT_CATEGORY_CODE", "") or "").strip()
    return raw if _MCC_RE.match(raw) else ""


def get_merchant_upi_config() -> tuple[str, str]:
    """Return configured (merchant_upi_id, merchant_name) without hardcoding any fallback VPA."""
    raw_vpa = (getattr(settings, "MERCHANT_UPI_ID", "") or "").strip()
    merchant_name = (getattr(settings, "MERCHANT_UPI_NAME", "AgriNest") or "AgriNest").strip() or "AgriNest"
    ok, normalized, _ = validate_real_upi_id(raw_vpa)
    if not ok:
        return "", merchant_name
    return normalized, merchant_name


def get_merchant_upi_issue() -> str:
    """Return validation message only when MERCHANT_UPI_ID env value is invalid or placeholder."""
    raw_vpa = (getattr(settings, "MERCHANT_UPI_ID", "") or "").strip()
    if not raw_vpa:
        return ""
    ok, _, reason = validate_real_upi_id(raw_vpa)
    return "" if ok else reason


def get_advance_discount_percent() -> Decimal:
    raw = str(getattr(settings, "ADVANCE_PAYMENT_DISCOUNT_PERCENT", "0") or "0").strip()
    try:
        pct = Decimal(raw)
    except (InvalidOperation, ValueError):
        return Decimal("0.00")
    if pct <= 0:
        return Decimal("0.00")
    return min(pct, Decimal("50.00")).quantize(Decimal("0.01"))


def calculate_payment_amounts(total_price: Decimal, payment_method: str) -> tuple[Decimal, Decimal]:
    total = total_price.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    if payment_method == "online_upi":
        pct = get_advance_discount_percent()
        if pct > 0:
            discount = (total * pct / Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            final_amount = max(Decimal("0.01"), (total - discount).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
            return discount, final_amount
    return Decimal("0.00"), total


def amount_to_paise(amount_inr: Decimal) -> int:
    return int((amount_inr.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP) * 100).to_integral_value())


def _razorpay_request(method: str, path: str, payload: dict | None = None) -> dict:
    key_id, key_secret, _ = get_razorpay_config()
    if not key_id or not key_secret:
        raise PaymentGatewayError(
            "Razorpay payment gateway is not configured on the server yet. "
            "Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET environment variables."
        )
    auth = base64.b64encode(f"{key_id}:{key_secret}".encode("utf-8")).decode("ascii")
    headers = {
        "Authorization": f"Basic {auth}",
        "Accept": "application/json",
    }
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    request = Request(f"https://api.razorpay.com{path}", data=data, headers=headers, method=method)
    try:
        with urlopen(request, timeout=15) as response:
            return json.loads(response.read().decode("utf-8"))
    except HTTPError as exc:
        raise PaymentGatewayError(f"Razorpay rejected the request (HTTP {exc.code}).") from exc
    except (URLError, TimeoutError, OSError, json.JSONDecodeError) as exc:
        raise PaymentGatewayError("Unable to reach Razorpay payment gateway right now.") from exc


def create_razorpay_order(*, amount_inr: Decimal, receipt: str, notes: dict) -> dict:
    paise = amount_to_paise(amount_inr)
    return _razorpay_request(
        "POST",
        "/v1/orders",
        {
            "amount": paise,
            "currency": "INR",
            "receipt": receipt[:40],
            "payment_capture": 1,
            "notes": notes,
        },
    )


def create_razorpay_refund(*, payment_id: str, amount_inr: Decimal, notes: dict) -> dict:
    safe_id = payment_id.strip()
    if not safe_id.startswith("pay_"):
        raise PaymentGatewayError("Invalid Razorpay payment identifier.")
    paise = amount_to_paise(amount_inr)
    return _razorpay_request(
        "POST",
        f"/v1/payments/{safe_id}/refund",
        {
            "amount": paise,
            "notes": notes,
        },
    )


def fetch_razorpay_payment(payment_id: str) -> dict:
    safe_id = payment_id.strip()
    if not safe_id.startswith("pay_"):
        raise PaymentGatewayError("Invalid Razorpay payment identifier.")
    return _razorpay_request("GET", f"/v1/payments/{safe_id}")


def verify_razorpay_signature(razorpay_order_id: str, razorpay_payment_id: str, razorpay_signature: str) -> bool:
    _, key_secret, _ = get_razorpay_config()
    if not key_secret or not razorpay_order_id or not razorpay_payment_id or not razorpay_signature:
        return False
    message = f"{razorpay_order_id}|{razorpay_payment_id}".encode("utf-8")
    expected = hmac.new(key_secret.encode("utf-8"), message, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, razorpay_signature.strip())


def verify_webhook_signature(raw_body: bytes, signature: str) -> bool:
    _, _, webhook_secret = get_razorpay_config()
    if not webhook_secret or not signature:
        return False
    expected = hmac.new(webhook_secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature.strip())
