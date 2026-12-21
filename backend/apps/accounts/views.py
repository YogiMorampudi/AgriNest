from datetime import timedelta
import logging
from smtplib import SMTPException
from urllib.parse import urlencode
import uuid

from django.conf import settings
from django.contrib.auth import authenticate, get_user_model, password_validation
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError
from django.core import signing
from django.core.mail import send_mail
from django.core.signing import BadSignature, SignatureExpired
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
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

from .models import AccountProfile, AuditLog
from .serializers import (
    AccountProfileSerializer,
    ClientTypeSerializer,
    ForgotPasswordSerializer,
    LoginSerializer,
    RegistrationSerializer,
    ResetPasswordSerializer,
    VerifyEmailSerializer,
)

User = get_user_model()
logger = logging.getLogger(__name__)
REFRESH_COOKIE = settings.AUTH_REFRESH_COOKIE_NAME
EMAIL_VERIFICATION_SALT = "agrinest.account.email-verification"


def csrf_failure(request, reason=""):
    return JsonResponse(
        {"detail": "Security token missing or expired. Please refresh the page and try again."},
        status=403,
    )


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
    send_mail(
        subject="Verify your AgriNest email",
        message=(
            f"Hello {_profile_for(user).full_name},\n\n"
            "Verify your email address to activate your AgriNest account:\n"
            f"{_verification_url(user)}\n\n"
            "This link expires in 24 hours. If you did not create this account, you can ignore this message."
        ),
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
        fail_silently=False,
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
    return JsonResponse({
        "csrfToken": get_token(request),
        "refreshAvailable": bool(request.COOKIES.get(REFRESH_COOKIE)),
    })


@method_decorator([csrf_protect, never_cache], name="dispatch")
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
            except (SMTPException, OSError):
                logger.exception("Failed to send verification email during registration")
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


@method_decorator([csrf_protect, never_cache], name="dispatch")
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


@method_decorator([csrf_protect, never_cache], name="dispatch")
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


@method_decorator([csrf_protect, never_cache], name="dispatch")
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


@method_decorator([csrf_protect, never_cache], name="dispatch")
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


@method_decorator([csrf_protect, never_cache], name="dispatch")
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
            except (SMTPException, OSError):
                logger.exception("Failed to resend verification email")
                return Response(
                    {"detail": "Verification email could not be sent right now. Please try again later."},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
        return Response(
            {"detail": "If an account needs verification, a new link has been sent."},
            status=status.HTTP_202_ACCEPTED,
        )


@method_decorator([csrf_protect, never_cache], name="dispatch")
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
                send_mail(
                    subject="Reset your AgriNest password",
                    message=(
                        "A password reset was requested for your AgriNest account.\n\n"
                        f"Choose a new password here:\n{reset_url}\n\n"
                        "This link expires after one hour. If you did not request this, you can ignore this message."
                    ),
                    from_email=settings.DEFAULT_FROM_EMAIL,
                    recipient_list=[user.email],
                    fail_silently=False,
                )
            except (SMTPException, OSError):
                logger.exception("Failed to send password reset email")
                return Response(
                    {"detail": "Password reset email could not be sent right now. Please try again later."},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
        return Response(
            {"detail": "If an account exists for that email, password reset instructions have been sent."},
            status=status.HTTP_202_ACCEPTED,
        )


@method_decorator([csrf_protect, never_cache], name="dispatch")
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
