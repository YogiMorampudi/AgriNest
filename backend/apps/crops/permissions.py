from rest_framework.permissions import SAFE_METHODS, BasePermission

from apps.accounts.models import AccountProfile
from apps.farms.models import Farm, FarmMembership


class CropAccessPermission(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request, view, obj):
        farm = obj if isinstance(obj, Farm) else obj.farm
        if request.user.is_superuser or self._is_super_admin(request.user):
            return True
        if farm.owner_id == request.user.pk:
            return True

        membership = FarmMembership.objects.filter(
            farm=farm,
            user=request.user,
        ).first()
        if request.method in SAFE_METHODS:
            return membership is not None
        return membership is not None and membership.role == FarmMembership.Role.FARM_ADMIN

    @staticmethod
    def _is_super_admin(user):
        return AccountProfile.objects.filter(
            user_id=user.pk,
            role=AccountProfile.Role.SUPER_ADMIN,
        ).exists()
