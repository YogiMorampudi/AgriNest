from django.urls import path

from .views import (
    ConfirmAccountDeletionView,
    DeleteAccountView,
    ForgotPasswordView,
    LoginView,
    LogoutView,
    MeView,
    RefreshView,
    RegisterView,
    RequestAccountDeletionView,
    ResendVerificationView,
    ResetPasswordView,
    VerifyEmailView,
    csrf_token,
)

urlpatterns = [
    path("csrf/", csrf_token, name="auth-csrf"),
    path("register/", RegisterView.as_view(), name="auth-register"),
    path("login/", LoginView.as_view(), name="auth-login"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    path("refresh/", RefreshView.as_view(), name="auth-refresh"),
    path("verify-email/", VerifyEmailView.as_view(), name="auth-verify-email"),
    path("resend-verification/", ResendVerificationView.as_view(), name="auth-resend-verification"),
    path("forgot-password/", ForgotPasswordView.as_view(), name="auth-forgot-password"),
    path("reset-password/", ResetPasswordView.as_view(), name="auth-reset-password"),
    path("me/", MeView.as_view(), name="auth-me"),
    path("delete-account/", DeleteAccountView.as_view(), name="auth-delete-account"),
    path("request-account-deletion/", RequestAccountDeletionView.as_view(), name="auth-request-deletion"),
    path("confirm-account-deletion/", ConfirmAccountDeletionView.as_view(), name="auth-confirm-deletion"),
]
