from rest_framework.permissions import BasePermission, SAFE_METHODS

from apps.accounts.models import AccountProfile
from apps.farms.models import Farm, FarmMembership


class InventoryAccessPermission(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request, view, obj):
        farm = obj if isinstance(obj, Farm) else obj.farm
        if request.user.is_superuser or self._is_super_admin(request.user):
            return True
        if farm.owner_id == request.user.pk:
            return True
        membership = FarmMembership.objects.filter(farm=farm, user=request.user).first()
        if membership is None:
            return False
        if request.method in SAFE_METHODS:
            return True
        if request.method == "DELETE":
            return membership.role == FarmMembership.Role.FARM_ADMIN
        return membership.role in (
            FarmMembership.Role.FARM_ADMIN,
            FarmMembership.Role.FARM_MANAGER,
        )

    @staticmethod
    def _is_super_admin(user):
        return AccountProfile.objects.filter(
            user_id=user.pk,
            role=AccountProfile.Role.SUPER_ADMIN,
        ).exists()
