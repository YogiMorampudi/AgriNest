from datetime import timedelta
from decimal import Decimal
from functools import wraps
import hashlib
import json
import logging
from smtplib import SMTPException
from urllib.parse import urlencode, urlsplit
import uuid

from django.conf import settings
from django.contrib.auth import authenticate, get_user_model, password_validation
from django.contrib.auth.tokens import default_token_generator
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.core import signing
from django.core.signing import BadSignature, SignatureExpired
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.http import JsonResponse
from django.middleware.csrf import (
    CSRF_SECRET_LENGTH,
    CSRF_TOKEN_LENGTH,
    InvalidTokenFormat,
    _check_token_format,
    _does_token_match,
    _unmask_cipher_token,
    get_token,
)
from django.utils import timezone
from django.utils.encoding import force_bytes, force_str
from django.utils.http import is_same_domain, urlsafe_base64_decode, urlsafe_base64_encode
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from django.views.decorators.http import require_GET
from django.utils.decorators import method_decorator
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken

from .emailing import EmailDeliveryError, send_account_email
from .models import AccountProfile, AuditLog
from .serializers import (
    AccountProfileSerializer,
    ClientTypeSerializer,
    ConfirmAccountDeletionSerializer,
    DeleteAccountSerializer,
    ForgotPasswordSerializer,
    LoginSerializer,
    RegistrationSerializer,
    RequestAccountDeletionSerializer,
    ResetPasswordSerializer,
    VerifyEmailSerializer,
)

User = get_user_model()
logger = logging.getLogger(__name__)
REFRESH_COOKIE = settings.AUTH_REFRESH_COOKIE_NAME
EMAIL_VERIFICATION_SALT = "agrinest.account.email-verification"
ACCOUNT_DELETION_SALT = "agrinest.account.delete"
MOBILE_CSRF_CACHE_PREFIX = "agrinest:csrf:"
MOBILE_CSRF_TTL_SECONDS = 60 * 60 * 24


def csrf_failure(request, reason=""):
    return JsonResponse(
        {"detail": "Security token missing or expired. Please refresh the page and try again."},
        status=403,
    )


def _csrf_cache_key(secret: str) -> str:
    digest = hashlib.sha256(secret.encode("utf-8")).hexdigest()
    return f"{MOBILE_CSRF_CACHE_PREFIX}{digest}"


def _extract_csrf_secret(token: str) -> str | None:
    if not token:
        return None
    try:
        _check_token_format(token)
    except InvalidTokenFormat:
        return None
    if len(token) == CSRF_TOKEN_LENGTH:
        return _unmask_cipher_token(token)
    if len(token) == CSRF_SECRET_LENGTH:
        return token
    return None


def _is_trusted_mobile_referer(request) -> bool:
    referer = request.META.get("HTTP_REFERER")
    if not referer:
        return True
    try:
        parsed = urlsplit(referer)
    except ValueError:
        return False
    if not parsed.scheme or not parsed.netloc:
        return False
    if request.is_secure() and parsed.scheme != "https":
        return False
    host = request.get_host()
    if is_same_domain(parsed.netloc, host):
        return True
    return any(
        is_same_domain(parsed.netloc, urlsplit(origin).netloc.lstrip("*"))
        for origin in settings.CSRF_TRUSTED_ORIGINS
    )


def _verify_stateless_mobile_auth_csrf(request, *, require_mobile_client_type: bool) -> bool:
    """
    Validate native mobile JSON auth requests while leaving browser/cookie CSRF checks untouched.
    Browsers always attach Origin and/or Sec-Fetch-* metadata on fetch/XHR/form POSTs; requests
    carrying any browser signal, web refresh cookie, or non-mobile client_type still run full
    Django CsrfViewMiddleware.
    """
    if request.method in ("GET", "HEAD", "OPTIONS", "TRACE"):
        return False
    if request.META.get("HTTP_ORIGIN"):
        return False
    if (
        request.META.get("HTTP_SEC_FETCH_SITE")
        or request.META.get("HTTP_SEC_FETCH_MODE")
        or request.META.get("HTTP_SEC_FETCH_DEST")
    ):
        return False
    if REFRESH_COOKIE in request.COOKIES:
        return False
    content_type = (request.content_type or "").split(";")[0].strip().lower()
    if content_type != "application/json":
        return False
    if not _is_trusted_mobile_referer(request):
        return False

    if require_mobile_client_type:
        try:
            body_data = json.loads(request.body.decode("utf-8")) if request.body else {}
        except (UnicodeDecodeError, json.JSONDecodeError):
            return False
        if not isinstance(body_data, dict) or body_data.get("client_type") != "mobile":
            return False

    header_token = (request.META.get(settings.CSRF_HEADER_NAME) or "").strip()
    secret = _extract_csrf_secret(header_token)
    if not secret:
        return False

    cookie_token = (request.COOKIES.get(settings.CSRF_COOKIE_NAME) or "").strip()
    if cookie_token:
        cookie_secret = _extract_csrf_secret(cookie_token)
        if cookie_secret and _does_token_match(header_token, cookie_secret):
            return True

    return cache.get(_csrf_cache_key(secret)) == "1"


def auth_csrf_protect(*, require_mobile_client_type: bool = False):
    """Apply Django csrf_protect for web/browser calls and verified token checks for native mobile."""

    def decorator(view_func):
        csrf_protected_view = csrf_protect(view_func)

        @wraps(view_func)
        def wrapped(request, *args, **kwargs):
            if (
                not getattr(request, "_dont_enforce_csrf_checks", False)
                and _verify_stateless_mobile_auth_csrf(
                    request,
                    require_mobile_client_type=require_mobile_client_type,
                )
            ):
                request.csrf_processing_done = True
                return view_func(request, *args, **kwargs)
            return csrf_protected_view(request, *args, **kwargs)

        return wrapped

    return decorator


def _client_ip(request):
    return request.META.get("REMOTE_ADDR") or None


def _audit(request, event, user=None):
    AuditLog.objects.create(
        actor=user,
        event=event,
        ip_address=_client_ip(request),
        user_agent=request.META.get("HTTP_USER_AGENT", "")[:500],
    )


def _profile_for(user):
    profile, _ = AccountProfile.objects.get_or_create(
        user=user,
        defaults={
            "full_name": " ".join(
                name for name in (user.first_name, user.last_name) if name
            ) or user.username,
            "mobile_number": "",
            "country": "",
            "state": "",
            "role": (
                AccountProfile.Role.SUPER_ADMIN if user.is_superuser
                else AccountProfile.Role.FARM_ADMIN if user.is_staff
                else AccountProfile.Role.FARMER
            ),
            "email_verified": user.is_staff,
        },
    )
    return profile


def _verification_url(user):
    profile = _profile_for(user)
    token = signing.dumps(
        {"user_id": user.pk, "nonce": str(profile.verification_nonce)},
        salt=EMAIL_VERIFICATION_SALT,
    )
    return f"{settings.FRONTEND_URL}/verify-email?{urlencode({'token': token})}"


def _send_verification_email(user):
    send_account_email(
        subject="Verify your AgriNest email",
        message=(
            f"Hello {_profile_for(user).full_name},\n\n"
            "Verify your email address to activate your AgriNest account:\n"
            f"{_verification_url(user)}\n\n"
            "This link expires in 24 hours. If you did not create this account, you can ignore this message."
        ),
        recipient=user.email,
    )


def _refresh_lifetime(remember_me):
    return timedelta(days=7 if remember_me else 1)


def _create_refresh(user, remember_me):
    refresh = RefreshToken.for_user(user)
    refresh["remember_me"] = remember_me
    refresh.set_exp(lifetime=_refresh_lifetime(remember_me))
    return refresh


def _session_response(user, refresh, client_type, remember_me, response_status=status.HTTP_200_OK):
    response_data = {
        "access": str(refresh.access_token),
        "user": AccountProfileSerializer(_profile_for(user)).data,
    }
    if client_type == "mobile":
        response_data["refresh"] = str(refresh)
    response = Response(response_data, status=response_status)
    if client_type == "web":
        response.set_cookie(
            key=REFRESH_COOKIE,
            value=str(refresh),
            max_age=settings.AUTH_REFRESH_COOKIE_MAX_AGE if remember_me else None,
            httponly=True,
            secure=settings.AUTH_REFRESH_COOKIE_SECURE,
            samesite=settings.AUTH_REFRESH_COOKIE_SAMESITE,
            path=settings.AUTH_REFRESH_COOKIE_PATH,
        )
    return response


def _clear_refresh_cookie(response):
    response.delete_cookie(
        REFRESH_COOKIE,
        path=settings.AUTH_REFRESH_COOKIE_PATH,
        samesite=settings.AUTH_REFRESH_COOKIE_SAMESITE,
    )
    return response


@require_GET
@ensure_csrf_cookie
@never_cache
def csrf_token(request):
    token = get_token(request)
    secret = request.META.get("CSRF_COOKIE")
    if secret:
        cache.set(_csrf_cache_key(secret), "1", timeout=MOBILE_CSRF_TTL_SECONDS)
    return JsonResponse({
        "csrfToken": token,
        "refreshAvailable": bool(request.COOKIES.get(REFRESH_COOKIE)),
    })


@method_decorator([auth_csrf_protect(require_mobile_client_type=False), never_cache], name="dispatch")
class RegisterView(APIView):
    serializer_class = RegistrationSerializer
    permission_classes = (AllowAny,)
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth_register"

    def post(self, request):
        serializer = RegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        first_name, _, last_name = data["full_name"].partition(" ")
        try:
            with transaction.atomic():
                user = User.objects.create_user(
                    username=data["email"],
                    email=data["email"],
                    password=data["password"],
                    first_name=first_name,
                    last_name=last_name,
                )
                profile = _profile_for(user)
                profile.full_name = data["full_name"]
                profile.mobile_number = data["mobile_number"]
                profile.country = data["country"]
                profile.state = data["state"]
                profile.account_type = data["account_type"]
                if data["account_type"] == AccountProfile.AccountType.FARM_MANAGER:
                    profile.role = AccountProfile.Role.FARM_MANAGER
                profile.save()
                _audit(request, AuditLog.Event.REGISTERED, user)
            try:
                _send_verification_email(user)
            except (EmailDeliveryError, SMTPException, OSError):
                logger.error("Verification email delivery failed during registration (user_id=%s)", user.pk)
                return Response(
                    {
                        "detail": (
                            "Account created, but the verification email could not be sent right now. "
                            "Please check SMTP settings and use 'Resend verification'."
                        )
                    },
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
        except IntegrityError:
            return Response(
                {"email": ["An account with this email already exists."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(
            {"detail": "Account created. Check your email for a verification link."},
            status=status.HTTP_201_CREATED,
        )


@method_decorator([auth_csrf_protect(require_mobile_client_type=True), never_cache], name="dispatch")
class LoginView(APIView):
    serializer_class = LoginSerializer
    permission_classes = (AllowAny,)
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth_login"

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        email = data["email"]
        user = authenticate(request, username=email, password=data["password"])
        if user is None:
            matched_username = (
                User.objects.filter(Q(email__iexact=email) | Q(username__iexact=email))
                .values_list("username", flat=True)
                .first()
            )
            if matched_username and matched_username != email:
                user = authenticate(request, username=matched_username, password=data["password"])
        if user is None or not user.is_active:
            _audit(request, AuditLog.Event.LOGIN_FAILED)
            return Response(
                {"detail": "Invalid email or password."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        profile = _profile_for(user)
        if not profile.email_verified:
            return Response(
                {"detail": "Verify your email address before signing in."},
                status=status.HTTP_403_FORBIDDEN,
            )
        _audit(request, AuditLog.Event.LOGIN_SUCCEEDED, user)
        refresh = _create_refresh(user, data["remember_me"])
        return _session_response(user, refresh, data["client_type"], data["remember_me"])


@method_decorator([auth_csrf_protect(require_mobile_client_type=True), never_cache], name="dispatch")
class RefreshView(APIView):
    serializer_class = ClientTypeSerializer
    permission_classes = (AllowAny,)
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth_refresh"

    def post(self, request):
        serializer = ClientTypeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        client_type = data["client_type"]
        raw_refresh = (
            data.get("refresh")
            if client_type == "mobile"
            else request.COOKIES.get(REFRESH_COOKIE)
        )
        if not raw_refresh:
            return _clear_refresh_cookie(Response(
                {"detail": "Refresh session is missing."},
                status=status.HTTP_401_UNAUTHORIZED,
            ))
        try:
            old_refresh = RefreshToken(raw_refresh)
            user = User.objects.get(pk=old_refresh["user_id"], is_active=True)
            profile = _profile_for(user)
            if not profile.email_verified:
                raise TokenError("Account email is not verified.")
            remember_me = bool(old_refresh.get("remember_me", True))
            with transaction.atomic():
                old_refresh.blacklist()
                new_refresh = _create_refresh(user, remember_me)
        except (TokenError, User.DoesNotExist, KeyError):
            return _clear_refresh_cookie(Response(
                {"detail": "Refresh session is invalid or expired. Sign in again."},
                status=status.HTTP_401_UNAUTHORIZED,
            ))
        return _session_response(user, new_refresh, client_type, remember_me)


@method_decorator([auth_csrf_protect(require_mobile_client_type=True), never_cache], name="dispatch")
class LogoutView(APIView):
    serializer_class = ClientTypeSerializer
    permission_classes = (AllowAny,)

    def post(self, request):
        serializer = ClientTypeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        raw_refresh = (
            data.get("refresh")
            if data["client_type"] == "mobile"
            else request.COOKIES.get(REFRESH_COOKIE)
        )
        if raw_refresh:
            try:
                RefreshToken(raw_refresh).blacklist()
            except TokenError:
                pass
        if request.user.is_authenticated:
            _audit(request, AuditLog.Event.LOGGED_OUT, request.user)
        return _clear_refresh_cookie(Response(status=status.HTTP_204_NO_CONTENT))


@method_decorator([auth_csrf_protect(require_mobile_client_type=False), never_cache], name="dispatch")
class VerifyEmailView(APIView):
    serializer_class = VerifyEmailSerializer
    permission_classes = (AllowAny,)
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth_verify_email"

    def post(self, request):
        serializer = VerifyEmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            payload = signing.loads(
                serializer.validated_data["token"],
                salt=EMAIL_VERIFICATION_SALT,
                max_age=settings.EMAIL_VERIFICATION_MAX_AGE,
            )
            profile = AccountProfile.objects.select_related("user").get(
                user_id=payload["user_id"],
                verification_nonce=payload["nonce"],
            )
        except (BadSignature, SignatureExpired, AccountProfile.DoesNotExist, KeyError, TypeError):
            return Response(
                {"detail": "This verification link is invalid or expired."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not profile.email_verified:
            profile.email_verified = True
            profile.verification_nonce = uuid.uuid4()
            profile.save(update_fields=("email_verified", "verification_nonce", "updated_at"))
            _audit(request, AuditLog.Event.EMAIL_VERIFIED, profile.user)
        return Response({"detail": "Email verified. You can now sign in."})


@method_decorator([auth_csrf_protect(require_mobile_client_type=False), never_cache], name="dispatch")
class ResendVerificationView(APIView):
    serializer_class = ForgotPasswordSerializer
    permission_classes = (AllowAny,)
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth_verify_email"

    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = User.objects.filter(
            Q(email__iexact=serializer.validated_data["email"]) | Q(
                username__iexact=serializer.validated_data["email"]
            ),
            is_active=True,
        ).first()
        if user and not _profile_for(user).email_verified:
            try:
                _send_verification_email(user)
            except (EmailDeliveryError, SMTPException, OSError):
                logger.error("Verification email delivery failed during resend (user_id=%s)", user.pk)
                return Response(
                    {"detail": "Verification email could not be sent right now. Please try again later."},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
        return Response(
            {"detail": "If an account needs verification, a new link has been sent."},
            status=status.HTTP_202_ACCEPTED,
        )


@method_decorator([auth_csrf_protect(require_mobile_client_type=False), never_cache], name="dispatch")
class ForgotPasswordView(APIView):
    serializer_class = ForgotPasswordSerializer
    permission_classes = (AllowAny,)
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth_password_reset"

    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"]
        user = User.objects.filter(
            Q(email__iexact=email) | Q(username__iexact=email),
            is_active=True,
        ).first()
        if user:
            _audit(request, AuditLog.Event.PASSWORD_RESET_REQUESTED, user)
            query = urlencode({
                "uid": urlsafe_base64_encode(force_bytes(user.pk)),
                "token": default_token_generator.make_token(user),
            })
            reset_url = f"{settings.FRONTEND_URL}/reset-password?{query}"
            try:
                send_account_email(
                    subject="Reset your AgriNest password",
                    message=(
                        "A password reset was requested for your AgriNest account.\n\n"
                        f"Choose a new password here:\n{reset_url}\n\n"
                        "This link expires after one hour. If you did not request this, you can ignore this message."
                    ),
                    recipient=user.email,
                )
            except (EmailDeliveryError, SMTPException, OSError):
                logger.error("Password reset email delivery failed (user_id=%s)", user.pk)
                return Response(
                    {"detail": "Password reset email could not be sent right now. Please try again later."},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
        return Response(
            {"detail": "If an account exists for that email, password reset instructions have been sent."},
            status=status.HTTP_202_ACCEPTED,
        )


@method_decorator([auth_csrf_protect(require_mobile_client_type=False), never_cache], name="dispatch")
class ResetPasswordView(APIView):
    serializer_class = ResetPasswordSerializer
    permission_classes = (AllowAny,)
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth_password_reset"

    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            user_id = force_str(urlsafe_base64_decode(data["uid"]))
            user = User.objects.get(pk=user_id, is_active=True)
        except (ValueError, TypeError, OverflowError, User.DoesNotExist):
            return Response(
                {"detail": "This password reset link is invalid or expired."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not default_token_generator.check_token(user, data["token"]):
            return Response(
                {"detail": "This password reset link is invalid or expired."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            password_validation.validate_password(data["password"], user=user)
        except ValidationError as error:
            return Response(
                {"password": list(error.messages)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        with transaction.atomic():
            user.set_password(data["password"])
            user.save(update_fields=("password",))
            outstanding = OutstandingToken.objects.filter(user=user)
            for token in outstanding:
                BlacklistedToken.objects.get_or_create(token=token)
            _audit(request, AuditLog.Event.PASSWORD_RESET_COMPLETED, user)
        return Response({"detail": "Password reset complete. Sign in with your new password."})


@method_decorator(never_cache, name="dispatch")
class MeView(APIView):
    serializer_class = AccountProfileSerializer
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        return Response(AccountProfileSerializer(_profile_for(request.user)).data)

    def patch(self, request):
        profile = _profile_for(request.user)
        serializer = AccountProfileSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            serializer.save()
            if "full_name" in serializer.validated_data:
                first_name, _, last_name = serializer.validated_data["full_name"].partition(" ")
                request.user.first_name = first_name
                request.user.last_name = last_name
                request.user.save(update_fields=("first_name", "last_name"))
            _audit(request, AuditLog.Event.PROFILE_UPDATED, request.user)
        return Response(serializer.data)


def _delete_and_anonymize_user_account(request, user) -> tuple[bool, str]:
    """Delete personal credentials/tokens/drafts and anonymize PII while preserving shared/order records."""
    from apps.farms.models import Farm, FarmMembership
    from apps.marketplace.models import (
        DevicePushToken,
        ListingEnquiry,
        MarketplaceNotification,
        OrderStatusHistory,
        ProduceListing,
        ProduceOrder,
        SavedListing,
    )

    with transaction.atomic():
        locked_user = User.objects.select_for_update().get(pk=user.pk)
        profile = _profile_for(locked_user)
        if locked_user.is_superuser or profile.role == AccountProfile.Role.SUPER_ADMIN:
            return False, "Super admin accounts must transfer admin privileges before deletion."

        now = timezone.now()

        # 1. Remove notification subscriptions, saved bookmarks, enquiries, and non-owner memberships
        DevicePushToken.objects.filter(user=locked_user).delete()
        MarketplaceNotification.objects.filter(recipient=locked_user).delete()
        SavedListing.objects.filter(user=locked_user).delete()
        ListingEnquiry.objects.filter(Q(sender=locked_user) | Q(recipient=locked_user)).delete()
        FarmMembership.objects.filter(user=locked_user).delete()

        # 2. Cancel buyer's still-pending orders and scrub personal buyer delivery/contact PII
        pending_buyer_orders = list(
            ProduceOrder.objects.select_for_update()
            .select_related("listing", "seller")
            .filter(buyer=locked_user, status=ProduceOrder.Status.PENDING)
        )
        for order in pending_buyer_orders:
            order.status = ProduceOrder.Status.CANCELLED
            order.cancelled_at = now
            order.status_note = "Buyer account deleted."
            order.delivery_location = ""
            order.contact_phone = ""
            order.notes = ""
            order.save(
                update_fields=(
                    "status",
                    "cancelled_at",
                    "status_note",
                    "delivery_location",
                    "contact_phone",
                    "notes",
                    "updated_at",
                )
            )
            OrderStatusHistory.objects.create(
                order=order,
                from_status=ProduceOrder.Status.PENDING,
                to_status=ProduceOrder.Status.CANCELLED,
                changed_by=None,
                note="Buyer account deleted — pending request cancelled.",
            )
            if order.seller_id != locked_user.pk and order.seller.is_active:
                MarketplaceNotification.objects.create(
                    recipient=order.seller,
                    order=order,
                    notification_type=MarketplaceNotification.Type.ORDER_STATUS,
                    title="Order request cancelled",
                    message=f"Pending order for {order.listing.title} was cancelled because the buyer account was deleted.",
                )

        ProduceOrder.objects.filter(buyer=locked_user).update(
            delivery_location="",
            contact_phone="",
            notes="",
        )

        # 3. Close pending seller requests, remove un-ordered listings, and anonymize ordered listings
        pending_seller_orders = list(
            ProduceOrder.objects.select_for_update()
            .select_related("listing", "buyer")
            .filter(seller=locked_user, status=ProduceOrder.Status.PENDING)
        )
        for order in pending_seller_orders:
            order.status = ProduceOrder.Status.REJECTED
            order.rejected_at = now
            order.rejection_reason = "Seller account deleted."
            order.save(update_fields=("status", "rejected_at", "rejection_reason", "updated_at"))
            OrderStatusHistory.objects.create(
                order=order,
                from_status=ProduceOrder.Status.PENDING,
                to_status=ProduceOrder.Status.REJECTED,
                changed_by=None,
                note="Seller account deleted.",
            )
            if order.buyer_id != locked_user.pk and order.buyer.is_active:
                MarketplaceNotification.objects.create(
                    recipient=order.buyer,
                    order=order,
                    notification_type=MarketplaceNotification.Type.ORDER_STATUS,
                    title="Order rejected",
                    message=f"Your pending order for {order.listing.title} could not be fulfilled because the seller account was deleted.",
                )

        for listing in ProduceListing.objects.filter(seller=locked_user):
            if listing.photo:
                try:
                    listing.photo.delete(save=False)
                except OSError:
                    pass
            if not listing.orders.exists():
                listing.delete()
            else:
                listing.availability_status = ProduceListing.AvailabilityStatus.PAUSED
                listing.quantity_available = Decimal("0.00")
                listing.description = ""
                listing.location_name = "Unavailable"
                listing.district = ""
                listing.state = ""
                listing.country = ""
                listing.postal_code = ""
                listing.latitude = None
                listing.longitude = None
                listing.photo = None
                listing.save(
                    update_fields=(
                        "availability_status",
                        "quantity_available",
                        "description",
                        "location_name",
                        "district",
                        "state",
                        "country",
                        "postal_code",
                        "latitude",
                        "longitude",
                        "photo",
                        "updated_at",
                    )
                )

        # 4. Delete solo unshared farms with zero marketplace order references
        for farm in Farm.objects.filter(owner=locked_user):
            has_other_members = farm.memberships.exclude(user=locked_user).exists()
            has_orders = ProduceOrder.objects.filter(listing__farm=farm).exists()
            if not has_other_members and not has_orders:
                farm.delete()
            elif not has_other_members and farm.cover_image:
                try:
                    farm.cover_image.delete(save=False)
                except OSError:
                    pass
                farm.cover_image = None
                farm.save(update_fields=("cover_image", "updated_at"))

        # 5. Revoke all JWT refresh tokens
        for token in OutstandingToken.objects.filter(user=locked_user):
            BlacklistedToken.objects.get_or_create(token=token)

        # 6. Anonymize PII and permanently disable credentials
        anon_id = uuid.uuid4().hex[:16]
        locked_user.username = f"deleted-{anon_id}"
        locked_user.email = f"deleted-{anon_id}@deleted.agrinest.invalid"
        locked_user.first_name = "Deleted"
        locked_user.last_name = "User"
        locked_user.is_active = False
        locked_user.is_staff = False
        locked_user.set_unusable_password()
        locked_user.save(
            update_fields=(
                "username",
                "email",
                "first_name",
                "last_name",
                "is_active",
                "is_staff",
                "password",
            )
        )

        profile.full_name = "Deleted Account"
        profile.mobile_number = ""
        profile.country = ""
        profile.state = ""
        profile.email_verified = False
        profile.verification_nonce = uuid.uuid4()
        profile.save(
            update_fields=(
                "full_name",
                "mobile_number",
                "country",
                "state",
                "email_verified",
                "verification_nonce",
                "updated_at",
            )
        )
        _audit(request, AuditLog.Event.ACCOUNT_DELETED, locked_user)

    return True, ""


@method_decorator([auth_csrf_protect(require_mobile_client_type=False), never_cache], name="dispatch")
class DeleteAccountView(APIView):
    serializer_class = DeleteAccountSerializer
    permission_classes = (IsAuthenticated,)

    def post(self, request):
        serializer = DeleteAccountSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        password = serializer.validated_data.get("password", "")
        if request.user.has_usable_password():
            if not password or not request.user.check_password(password):
                return Response(
                    {"password": ["Incorrect password. Enter your current password to delete this account."]},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        ok, err_msg = _delete_and_anonymize_user_account(request, request.user)
        if not ok:
            return Response({"detail": err_msg}, status=status.HTTP_400_BAD_REQUEST)
        return _clear_refresh_cookie(
            Response(
                {"detail": "Your AgriNest account has been deleted and personal data anonymized."},
                status=status.HTTP_200_OK,
            )
        )


@method_decorator([auth_csrf_protect(require_mobile_client_type=False), never_cache], name="dispatch")
class RequestAccountDeletionView(APIView):
    serializer_class = RequestAccountDeletionSerializer
    permission_classes = (AllowAny,)
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth_password_reset"

    def post(self, request):
        serializer = RequestAccountDeletionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"]
        user = User.objects.filter(
            Q(email__iexact=email) | Q(username__iexact=email),
            is_active=True,
        ).first()
        if user:
            profile = _profile_for(user)
            if not user.is_superuser and profile.role != AccountProfile.Role.SUPER_ADMIN:
                _audit(request, AuditLog.Event.ACCOUNT_DELETION_REQUESTED, user)
                token = signing.dumps(
                    {"user_id": user.pk, "nonce": str(profile.verification_nonce)},
                    salt=ACCOUNT_DELETION_SALT,
                )
                delete_url = f"{settings.FRONTEND_URL}/delete-account?{urlencode({'token': token})}"
                try:
                    send_account_email(
                        subject="Confirm AgriNest account deletion",
                        message=(
                            "A permanent account deletion request was submitted for your AgriNest account.\n\n"
                            f"To review what is removed and confirm deletion, open:\n{delete_url}\n\n"
                            "This link expires in 1 hour. If you did not request deletion, ignore this email and your account remains unchanged."
                        ),
                        recipient=user.email,
                    )
                except (EmailDeliveryError, SMTPException, OSError):
                    logger.error("Account deletion email delivery failed (user_id=%s)", user.pk)
                    return Response(
                        {"detail": "Account deletion confirmation email could not be sent right now. Please try again later."},
                        status=status.HTTP_503_SERVICE_UNAVAILABLE,
                    )
        return Response(
            {
                "detail": (
                    "If an active AgriNest account matches that email, "
                    "a confirmation link has been sent to complete account deletion."
                )
            },
            status=status.HTTP_202_ACCEPTED,
        )


@method_decorator([auth_csrf_protect(require_mobile_client_type=False), never_cache], name="dispatch")
class ConfirmAccountDeletionView(APIView):
    serializer_class = ConfirmAccountDeletionSerializer
    permission_classes = (AllowAny,)
    throttle_classes = (ScopedRateThrottle,)
    throttle_scope = "auth_verify_email"

    def post(self, request):
        serializer = ConfirmAccountDeletionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            payload = signing.loads(
                serializer.validated_data["token"],
                salt=ACCOUNT_DELETION_SALT,
                max_age=settings.PASSWORD_RESET_TIMEOUT,
            )
            profile = AccountProfile.objects.select_related("user").get(
                user_id=payload["user_id"],
                verification_nonce=payload["nonce"],
                user__is_active=True,
            )
        except (BadSignature, SignatureExpired, AccountProfile.DoesNotExist, KeyError, TypeError):
            return Response(
                {"detail": "This account deletion link is invalid or has expired."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        ok, err_msg = _delete_and_anonymize_user_account(request, profile.user)
        if not ok:
            return Response({"detail": err_msg}, status=status.HTTP_400_BAD_REQUEST)
        return _clear_refresh_cookie(
            Response(
                {"detail": "Your AgriNest account has been permanently deleted and personal data anonymized."},
                status=status.HTTP_200_OK,
            )
        )
