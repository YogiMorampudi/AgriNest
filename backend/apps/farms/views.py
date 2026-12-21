from django.db import transaction
from django.db.models import BooleanField, Exists, OuterRef, Q, Value
from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated

from apps.accounts.models import AccountProfile
from .models import Farm, FarmMembership
from .permissions import FarmAccessPermission
from .serializers import FarmSerializer


class FarmViewSet(viewsets.ModelViewSet):
    serializer_class = FarmSerializer
    queryset = Farm.objects.none()
    permission_classes = (IsAuthenticated, FarmAccessPermission)
    http_method_names = ["get", "post", "patch", "put", "delete", "head", "options"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Farm.objects.none()
        if self.request.user.is_superuser or self._is_super_admin():
            return Farm.objects.annotate(
                can_manage=Value(True, output_field=BooleanField())
            )
        admin_membership = FarmMembership.objects.filter(
            farm_id=OuterRef("pk"),
            user=self.request.user,
            role=FarmMembership.Role.FARM_ADMIN,
        )
        return Farm.objects.filter(
            Q(owner=self.request.user) | Q(memberships__user=self.request.user)
        ).distinct().annotate(can_manage=Exists(admin_membership))

    def _is_super_admin(self):
        return AccountProfile.objects.filter(
            user_id=self.request.user.pk,
            role=AccountProfile.Role.SUPER_ADMIN,
        ).exists()

    def perform_create(self, serializer):
        with transaction.atomic():
            farm = serializer.save(owner=self.request.user)
            FarmMembership.objects.create(
                farm=farm,
                user=self.request.user,
                role=FarmMembership.Role.FARM_ADMIN,
            )
            serializer.instance = self.get_queryset().get(pk=farm.pk)
