from django.db import transaction
from django.db.models import BooleanField, Case, Count, Exists, OuterRef, Q, Value, When
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.models import AccountProfile
from apps.farms.models import Farm, FarmActivity, FarmMembership
from apps.farms.views import _private_file_response
from .models import Crop, CropStageLog
from .permissions import CropAccessPermission
from .serializers import CropSerializer, CropStageLogSerializer


class CropViewSet(viewsets.ModelViewSet):
    serializer_class = CropSerializer
    queryset = Crop.objects.none()
    permission_classes = (IsAuthenticated, CropAccessPermission)
    parser_classes = (JSONParser, MultiPartParser, FormParser)
    http_method_names = ["get", "post", "patch", "put", "delete", "head", "options"]
    filterset_fields = ("farm", "status", "category", "growth_stage")
    search_fields = ("name", "variety", "farm__name", "notes")
    ordering_fields = (
        "name",
        "area_acres",
        "plant_count",
        "planted_on",
        "expected_harvest_on",
        "created_at",
    )
    ordering = ("name", "farm__name")

    def get_accessible_farms(self):
        if self.request.user.is_superuser or self._is_super_admin():
            return Farm.objects.all()
        return Farm.objects.filter(
            Q(owner=self.request.user) | Q(memberships__user=self.request.user)
        ).distinct()

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Crop.objects.none()
        base_qs = Crop.objects.select_related("farm").annotate(
            stage_log_count=Count("stage_logs", distinct=True)
        )
        if self.request.user.is_superuser or self._is_super_admin():
            return base_qs.annotate(
                can_manage=Value(True, output_field=BooleanField())
            )
        admin_membership = FarmMembership.objects.filter(
            farm_id=OuterRef("farm_id"),
            user=self.request.user,
            role=FarmMembership.Role.FARM_ADMIN,
        )
        return base_qs.filter(
            farm__in=self.get_accessible_farms()
        ).annotate(
            can_manage=Case(
                When(farm__owner=self.request.user, then=Value(True)),
                default=Exists(admin_membership),
                output_field=BooleanField(),
            )
        )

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
        with transaction.atomic():
            crop = serializer.save()
            FarmActivity.objects.create(
                farm=crop.farm,
                crop=crop,
                activity_type=FarmActivity.ActivityType.PLANTING,
                title=f"Added crop: {crop.name}",
                description=(
                    f"{crop.get_category_display()} · {crop.area_acres} acres"
                    + (f" · {crop.plant_count} plants/trees" if crop.plant_count else "")
                ),
                performed_on=crop.planted_on or timezone.localdate(),
                created_by=self.request.user,
            )
            serializer.instance = self.get_queryset().get(pk=crop.pk)

    def perform_update(self, serializer):
        farm = serializer.validated_data.get("farm", serializer.instance.farm)
        self.check_object_permissions(self.request, farm)
        prev_status = serializer.instance.status
        with transaction.atomic():
            crop = serializer.save()
            if prev_status != Crop.Status.HARVESTED and crop.status == Crop.Status.HARVESTED:
                FarmActivity.objects.create(
                    farm=crop.farm,
                    crop=crop,
                    activity_type=FarmActivity.ActivityType.HARVEST,
                    title=f"Harvested crop: {crop.name}",
                    description=crop.notes[:300] if crop.notes else f"Marked {crop.name} as harvested.",
                    performed_on=timezone.localdate(),
                    created_by=self.request.user,
                )
            serializer.instance = self.get_queryset().get(pk=crop.pk)

    @action(detail=True, methods=["get"], url_path="photo")
    def photo(self, request, pk=None):
        crop = self.get_object()
        return _private_file_response(crop.photo, inline=True)

    @action(detail=True, methods=["get", "post"], url_path="stages")
    def stages(self, request, pk=None):
        crop = self.get_object()
        if request.method == "GET":
            logs = crop.stage_logs.select_related("recorded_by", "recorded_by__account_profile")
            return Response(CropStageLogSerializer(logs, many=True).data)

        serializer = CropStageLogSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            log = serializer.save(crop=crop, recorded_by=request.user)
            update_fields = ["growth_stage", "updated_at"]
            crop.growth_stage = log.stage
            if log.plant_count is not None:
                crop.plant_count = log.plant_count
                update_fields.append("plant_count")
            if log.stage == Crop.GrowthStage.HARVESTED:
                crop.status = Crop.Status.HARVESTED
                update_fields.append("status")
            crop.save(update_fields=update_fields)
            FarmActivity.objects.create(
                farm=crop.farm,
                crop=crop,
                activity_type=FarmActivity.ActivityType.SCOUTING,
                title=f"Growth stage: {crop.name} → {log.get_stage_display()}",
                description=(
                    f"Health: {log.get_health_status_display()}"
                    + (f" · Plants: {log.plant_count}" if log.plant_count is not None else "")
                    + (f"\n{log.notes}" if log.notes else "")
                ),
                performed_on=log.observed_on,
                created_by=request.user,
            )
        log = CropStageLog.objects.select_related("recorded_by", "recorded_by__account_profile").get(pk=log.pk)
        return Response(CropStageLogSerializer(log).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["delete"], url_path=r"stages/(?P<log_id>[0-9a-f-]+)")
    def stage_detail(self, request, pk=None, log_id=None):
        crop = self.get_object()
        log = get_object_or_404(CropStageLog, pk=log_id, crop=crop)
        log.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=["get"], url_path=r"stages/(?P<log_id>[0-9a-f-]+)/photo")
    def stage_photo(self, request, pk=None, log_id=None):
        crop = self.get_object()
        log = get_object_or_404(CropStageLog, pk=log_id, crop=crop)
        return _private_file_response(log.photo, inline=True)
