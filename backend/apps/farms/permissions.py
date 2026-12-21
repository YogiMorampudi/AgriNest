from rest_framework.permissions import BasePermission, SAFE_METHODS

from apps.accounts.models import AccountProfile
from .models import FarmMembership


class FarmAccessPermission(BasePermission):
    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        if getattr(view, "action", None) != "create":
            return True
        role = AccountProfile.objects.filter(user_id=request.user.pk).values_list(
            "role", flat=True
        ).first()
        if role is None:
            return request.user.is_superuser
        return role in (
            AccountProfile.Role.SUPER_ADMIN,
            AccountProfile.Role.FARM_ADMIN,
            AccountProfile.Role.FARMER,
        )

    def has_object_permission(self, request, view, obj):
        if request.user.is_superuser or self._is_super_admin(request.user):
            return True
        if obj.owner_id == request.user.pk and request.method in SAFE_METHODS:
            return True
        membership = FarmMembership.objects.filter(farm=obj, user=request.user).first()
        if membership is None:
            return False
        if request.method in SAFE_METHODS:
            return True
        return membership.role == FarmMembership.Role.FARM_ADMIN

    @staticmethod
    def _is_super_admin(user):
        return AccountProfile.objects.filter(
            user_id=user.pk,
            role=AccountProfile.Role.SUPER_ADMIN,
        ).exists()
