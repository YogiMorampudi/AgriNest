import uuid

from django.conf import settings
from django.db import models


class AccountProfile(models.Model):
    class Role(models.TextChoices):
        SUPER_ADMIN = "super_admin", "Super Admin"
        FARM_ADMIN = "farm_admin", "Farm Admin"
        FARMER = "farmer", "Farmer"
        FARM_MANAGER = "farm_manager", "Farm Manager"
        FARM_WORKER = "farm_worker", "Farm Worker"

    class AccountType(models.TextChoices):
        FARMER = "farmer", "Farmer"
        FARM_MANAGER = "farm_manager", "Farm Manager"
        AGRICULTURAL_BUSINESS = "agricultural_business", "Agricultural Business"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="account_profile",
    )
    full_name = models.CharField(max_length=150)
    mobile_number = models.CharField(max_length=16)
    country = models.CharField(max_length=100)
    state = models.CharField(max_length=100)
    upi_id = models.CharField(max_length=120, blank=True, default="")
    account_type = models.CharField(
        max_length=32,
        choices=AccountType.choices,
        default=AccountType.FARMER,
    )
    role = models.CharField(
        max_length=24,
        choices=Role.choices,
        default=Role.FARMER,
        db_index=True,
    )
    email_verified = models.BooleanField(default=False)
    verification_nonce = models.UUIDField(default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.full_name} ({self.user.email})"


class AuditLog(models.Model):
    class Event(models.TextChoices):
        REGISTERED = "registered", "Account registered"
        LOGIN_SUCCEEDED = "login_succeeded", "Login succeeded"
        LOGIN_FAILED = "login_failed", "Login failed"
        LOGGED_OUT = "logged_out", "Logged out"
        EMAIL_VERIFIED = "email_verified", "Email verified"
        PASSWORD_RESET_REQUESTED = "password_reset_requested", "Password reset requested"
        PASSWORD_RESET_COMPLETED = "password_reset_completed", "Password reset completed"
        PROFILE_UPDATED = "profile_updated", "Profile updated"
        ACCOUNT_DELETION_REQUESTED = "account_deletion_requested", "Account deletion requested"
        ACCOUNT_DELETED = "account_deleted", "Account deleted"

    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="security_audit_events",
    )
    event = models.CharField(max_length=40, choices=Event.choices, db_index=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ("-created_at",)

    def __str__(self):
        return f"{self.event} at {self.created_at:%Y-%m-%d %H:%M:%S}"
