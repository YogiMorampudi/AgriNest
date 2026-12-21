from django.contrib import admin

from .models import AccountProfile, AuditLog


@admin.register(AccountProfile)
class AccountProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "full_name", "role", "email_verified", "created_at")
    list_filter = ("role", "email_verified", "account_type")
    search_fields = ("user__email", "full_name", "mobile_number")
    readonly_fields = ("created_at", "updated_at", "verification_nonce")


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ("event", "actor", "ip_address", "created_at")
    list_filter = ("event", "created_at")
    search_fields = ("actor__email", "ip_address")
    readonly_fields = ("actor", "event", "ip_address", "user_agent", "created_at")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
