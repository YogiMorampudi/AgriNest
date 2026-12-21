from django.db.models import BooleanField, Exists, OuterRef, Q, Value
from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated

from apps.accounts.models import AccountProfile
from apps.farms.models import Farm, FarmMembership
from .models import Crop
from .permissions import CropAccessPermission
from .serializers import CropSerializer


class CropViewSet(viewsets.ModelViewSet):
    serializer_class = CropSerializer
    queryset = Crop.objects.none()
    permission_classes = (IsAuthenticated, CropAccessPermission)
    http_method_names = ["get", "post", "patch", "put", "delete", "head", "options"]

    def get_accessible_farms(self):
        if self.request.user.is_superuser or self._is_super_admin():
            return Farm.objects.all()
        return Farm.objects.filter(
            Q(owner=self.request.user) | Q(memberships__user=self.request.user)
        ).distinct()

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Crop.objects.none()
        if self.request.user.is_superuser or self._is_super_admin():
            return Crop.objects.select_related("farm").annotate(
                can_manage=Value(True, output_field=BooleanField())
            )
        admin_membership = FarmMembership.objects.filter(
            farm_id=OuterRef("farm_id"),
            user=self.request.user,
            role=FarmMembership.Role.FARM_ADMIN,
        )
        return Crop.objects.filter(
            farm__in=self.get_accessible_farms()
        ).select_related("farm").annotate(can_manage=Exists(admin_membership))

    def get_serializer(self, *args, **kwargs):
        serializer = super().get_serializer(*args, **kwargs)
        if getattr(self, "swagger_fake_view", False):
            return serializer
        serializer_instance = getattr(serializer, "child", serializer)
        serializer_instance.fields["farm"].queryset = self.get_accessible_farms()
        return serializer

    def _is_super_admin(self):
        return AccountProfile.objects.filter(
            user_id=self.request.user.pk,
            role=AccountProfile.Role.SUPER_ADMIN,
        ).exists()

    def perform_create(self, serializer):
        farm = serializer.validated_data["farm"]
        self.check_object_permissions(self.request, farm)
        crop = serializer.save()
        serializer.instance = self.get_queryset().get(pk=crop.pk)

    def perform_update(self, serializer):
        farm = serializer.validated_data.get("farm", serializer.instance.farm)
        self.check_object_permissions(self.request, farm)
        crop = serializer.save()
        serializer.instance = self.get_queryset().get(pk=crop.pk)
