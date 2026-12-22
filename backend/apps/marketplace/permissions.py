from rest_framework.permissions import BasePermission, SAFE_METHODS

from apps.accounts.models import AccountProfile


class IsSellerOrReadOnly(BasePermission):
    def has_object_permission(self, request, view, obj):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.method in SAFE_METHODS:
            return True
        return obj.seller_id == request.user.pk or request.user.is_superuser


class IsOrderParticipant(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request, view, obj):
        return (
            obj.buyer_id == request.user.pk
            or obj.seller_id == request.user.pk
            or request.user.is_superuser
        )


class IsSuperAdmin(BasePermission):
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if request.user.is_superuser:
            return True
        return AccountProfile.objects.filter(
            user_id=request.user.pk,
            role=AccountProfile.Role.SUPER_ADMIN,
        ).exists()
