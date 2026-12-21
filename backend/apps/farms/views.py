from datetime import date
from decimal import Decimal
import mimetypes

from django.db import IntegrityError, transaction
from django.db.models import BooleanField, Case, Count, Exists, OuterRef, Q, Sum, Value, When
from django.db.models.functions import TruncMonth
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.models import AccountProfile
from apps.crops.models import Crop
from .models import Farm, FarmActivity, FarmMembership
from .permissions import FarmAccessPermission, FarmActivityPermission
from .serializers import (
    FarmActivitySerializer,
    FarmMembershipCreateSerializer,
    FarmMembershipSerializer,
    FarmMembershipUpdateSerializer,
    FarmSerializer,
)


def _private_file_response(file_field, inline=True):
    if not file_field:
        return Response({"detail": "File not found."}, status=status.HTTP_404_NOT_FOUND)
    filename = file_field.name.rsplit("/", 1)[-1]
    content_type, _ = mimetypes.guess_type(filename)
    response = FileResponse(
        file_field.open("rb"),
        content_type=content_type or "application/octet-stream",
    )
    disposition = "inline" if inline and (content_type or "").startswith("image/") else "attachment"
    response["Content-Disposition"] = f'{disposition}; filename="{filename}"'
    response["X-Content-Type-Options"] = "nosniff"
    response["Cache-Control"] = "private, max-age=300"
    return response


class FarmViewSet(viewsets.ModelViewSet):
    serializer_class = FarmSerializer
    queryset = Farm.objects.none()
    permission_classes = (IsAuthenticated, FarmAccessPermission)
    parser_classes = (JSONParser, MultiPartParser, FormParser)
    http_method_names = ["get", "post", "patch", "put", "delete", "head", "options"]
    filterset_fields = ("soil_type", "water_source", "irrigation_type")
    search_fields = ("name", "location", "soil_type", "water_source", "irrigation_type")
    ordering_fields = ("name", "land_area_acres", "created_at", "updated_at")
    ordering = ("name",)

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Farm.objects.none()
        base_qs = Farm.objects.annotate(
            crop_count=Count("crops", distinct=True),
            member_count=Count("memberships", distinct=True),
        )
        if self.request.user.is_superuser or self._is_super_admin():
            return base_qs.annotate(
                can_manage=Value(True, output_field=BooleanField())
            )
        admin_membership = FarmMembership.objects.filter(
            farm_id=OuterRef("pk"),
            user=self.request.user,
            role=FarmMembership.Role.FARM_ADMIN,
        )
        return base_qs.filter(
            Q(owner=self.request.user) | Q(memberships__user=self.request.user)
        ).distinct().annotate(
            can_manage=Case(
                When(owner=self.request.user, then=Value(True)),
                default=Exists(admin_membership),
                output_field=BooleanField(),
            )
        )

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
            FarmActivity.objects.create(
                farm=farm,
                activity_type=FarmActivity.ActivityType.NOTE,
                title=f"Registered farm: {farm.name}",
                description=f"Location: {farm.location} · {farm.land_area_acres} acres",
                performed_on=timezone.localdate(),
                created_by=self.request.user,
            )
            serializer.instance = self.get_queryset().get(pk=farm.pk)

    @action(detail=True, methods=["get"], url_path="cover-image")
    def cover_image(self, request, pk=None):
        farm = self.get_object()
        return _private_file_response(farm.cover_image, inline=True)

    @action(detail=False, methods=["get"], url_path="summary")
    def summary(self, request):
        farms_qs = self.get_queryset()
        farm_agg = farms_qs.aggregate(
            farm_count=Count("id", distinct=True),
            total_acres=Sum("land_area_acres"),
        )
        primary_farm_name = farms_qs.order_by("name").values_list("name", flat=True).first() or ""

        crops_qs = Crop.objects.filter(farm__in=farms_qs)
        crop_agg = crops_qs.aggregate(
            allocated_acres=Sum("area_acres"),
            total_plants=Sum("plant_count"),
        )
        status_rows = crops_qs.values("status").annotate(total=Count("id"))
        status_counts = {choice: 0 for choice, _ in Crop.Status.choices}
        for row in status_rows:
            if row["status"] in status_counts:
                status_counts[row["status"]] = row["total"]

        category_labels = dict(Crop.Category.choices)
        category_rows = (
            crops_qs.values("category")
            .annotate(total=Count("id"), acres=Sum("area_acres"))
            .order_by("-total")
        )
        category_distribution = [
            {
                "key": row["category"],
                "name": category_labels.get(row["category"], row["category"]),
                "value": row["total"],
                "acres": str((row["acres"] or Decimal("0.00")).quantize(Decimal("0.01"))),
            }
            for row in category_rows
        ]

        stage_labels = dict(Crop.GrowthStage.choices)
        stage_rows = crops_qs.values("growth_stage").annotate(total=Count("id"))
        stage_map = {row["growth_stage"]: row["total"] for row in stage_rows}
        growth_stage_counts = [
            {"key": key, "name": label, "value": stage_map.get(key, 0)}
            for key, label in stage_labels.items()
            if stage_map.get(key, 0) > 0
        ]

        activities_qs = FarmActivity.objects.filter(farm__in=farms_qs)
        act_agg = activities_qs.aggregate(
            activity_count=Count("id"),
            total_cost=Sum("cost"),
        )

        # Real 6-month trend using TruncMonth (PostgreSQL & SQLite compatible)
        today = timezone.localdate()
        month_starts = []
        y, m = today.year, today.month
        for _ in range(6):
            month_starts.append(date(y, m, 1))
            m -= 1
            if m == 0:
                m = 12
                y -= 1
        month_starts.reverse()
        since_date = month_starts[0]
        trend_rows = (
            activities_qs.filter(performed_on__gte=since_date)
            .annotate(month=TruncMonth("performed_on"))
            .values("month")
            .annotate(count=Count("id"), cost=Sum("cost"))
            .order_by("month")
        )
        trend_map = {}
        for row in trend_rows:
            row_month = row["month"]
            if row_month is None:
                continue
            key = (row_month.year, row_month.month)
            trend_map[key] = {
                "count": row["count"] or 0,
                "cost": float((row["cost"] or Decimal("0.00")).quantize(Decimal("0.01"))),
            }
        monthly_activity_trend = [
            {
                "label": ms.strftime("%b"),
                "activities": trend_map.get((ms.year, ms.month), {}).get("count", 0),
                "cost": trend_map.get((ms.year, ms.month), {}).get("cost", 0.0),
            }
            for ms in month_starts
        ]

        recent_activities = [
            {
                "id": str(act.id),
                "title": act.title,
                "farm_name": act.farm.name,
                "crop_name": act.crop.name if act.crop_id else "",
                "activity_type": act.activity_type,
                "activity_type_label": act.get_activity_type_display(),
                "performed_on": act.performed_on.isoformat(),
                "cost": str(act.cost) if act.cost is not None else None,
            }
            for act in activities_qs.select_related("farm", "crop")[:5]
        ]

        upcoming_harvests = [
            {
                "id": str(crop.id),
                "name": crop.name,
                "variety": crop.variety,
                "farm_name": crop.farm.name,
                "growth_stage_label": crop.get_growth_stage_display(),
                "expected_harvest_on": crop.expected_harvest_on.isoformat(),
                "area_acres": str(crop.area_acres),
            }
            for crop in crops_qs.filter(
                status__in=(Crop.Status.PLANNED, Crop.Status.ACTIVE),
                expected_harvest_on__isnull=False,
            )
            .select_related("farm")
            .order_by("expected_harvest_on")[:5]
        ]

        crop_count = sum(status_counts.values())
        total_acres = (farm_agg["total_acres"] or Decimal("0.00")).quantize(Decimal("0.01"))
        allocated_acres = (crop_agg["allocated_acres"] or Decimal("0.00")).quantize(Decimal("0.01"))
        unallocated_acres = max(Decimal("0.00"), total_acres - allocated_acres).quantize(Decimal("0.01"))
        total_activity_cost = (act_agg["total_cost"] or Decimal("0.00")).quantize(Decimal("0.01"))

        return Response({
            "farm_count": farm_agg["farm_count"] or 0,
            "total_acres": str(total_acres),
            "allocated_acres": str(allocated_acres),
            "unallocated_acres": str(unallocated_acres),
            "primary_farm_name": primary_farm_name,
            "crop_count": crop_count,
            "active_crop_count": status_counts.get(Crop.Status.ACTIVE, 0),
            "total_plants": crop_agg["total_plants"] or 0,
            "status_counts": status_counts,
            "category_distribution": category_distribution,
            "growth_stage_counts": growth_stage_counts,
            "activity_count": act_agg["activity_count"] or 0,
            "total_activity_cost": str(total_activity_cost),
            "monthly_activity_trend": monthly_activity_trend,
            "recent_activities": recent_activities,
            "upcoming_harvests": upcoming_harvests,
        })

    @action(detail=True, methods=["get", "post"], url_path="members")
    def members(self, request, pk=None):
        farm = self.get_object()
        if request.method == "GET":
            memberships = (
                FarmMembership.objects.filter(farm=farm)
                .select_related("farm", "user", "user__account_profile")
                .order_by("created_at")
            )
            return Response(FarmMembershipSerializer(memberships, many=True).data)

        serializer = FarmMembershipCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        target_user = serializer.context["target_user"]
        role = serializer.validated_data["role"]
        try:
            membership = FarmMembership.objects.create(farm=farm, user=target_user, role=role)
        except IntegrityError:
            return Response(
                {"email": ["This user is already a member of this farm."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        membership = FarmMembership.objects.select_related("farm", "user", "user__account_profile").get(pk=membership.pk)
        return Response(FarmMembershipSerializer(membership).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["patch", "delete"], url_path=r"members/(?P<membership_id>\d+)")
    def member_detail(self, request, pk=None, membership_id=None):
        farm = self.get_object()
        membership = get_object_or_404(
            FarmMembership.objects.select_related("farm", "user", "user__account_profile"),
            pk=membership_id,
            farm=farm,
        )
        if request.method == "PATCH":
            serializer = FarmMembershipUpdateSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            new_role = serializer.validated_data["role"]
            if (
                membership.user_id == farm.owner_id
                and new_role != FarmMembership.Role.FARM_ADMIN
            ):
                return Response(
                    {"role": ["The farm owner must remain a farm admin."]},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if (
                membership.role == FarmMembership.Role.FARM_ADMIN
                and new_role != FarmMembership.Role.FARM_ADMIN
                and FarmMembership.objects.filter(
                    farm=farm,
                    role=FarmMembership.Role.FARM_ADMIN,
                ).count() <= 1
            ):
                return Response(
                    {"role": ["At least one farm admin must remain on the farm."]},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            membership.role = new_role
            membership.save(update_fields=("role",))
            return Response(FarmMembershipSerializer(membership).data)

        if membership.user_id == farm.owner_id:
            return Response(
                {"detail": "The farm owner cannot be removed from their farm."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if (
            membership.role == FarmMembership.Role.FARM_ADMIN
            and FarmMembership.objects.filter(
                farm=farm,
                role=FarmMembership.Role.FARM_ADMIN,
            ).count() <= 1
        ):
            return Response(
                {"detail": "At least one farm admin must remain on the farm."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        membership.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class FarmActivityViewSet(viewsets.ModelViewSet):
    serializer_class = FarmActivitySerializer
    queryset = FarmActivity.objects.none()
    permission_classes = (IsAuthenticated, FarmActivityPermission)
    parser_classes = (JSONParser, MultiPartParser, FormParser)
    http_method_names = ["get", "post", "patch", "put", "delete", "head", "options"]
    filterset_fields = ("farm", "crop", "activity_type")
    search_fields = ("title", "description", "farm__name", "crop__name")
    ordering_fields = ("performed_on", "created_at", "cost")
    ordering = ("-performed_on", "-created_at")

    def get_accessible_farms(self):
        if self.request.user.is_superuser or self._is_super_admin():
            return Farm.objects.all()
        return Farm.objects.filter(
            Q(owner=self.request.user) | Q(memberships__user=self.request.user)
        ).distinct()

    def _is_super_admin(self):
        return AccountProfile.objects.filter(
            user_id=self.request.user.pk,
            role=AccountProfile.Role.SUPER_ADMIN,
        ).exists()

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return FarmActivity.objects.none()
        qs = FarmActivity.objects.select_related("farm", "crop", "created_by", "created_by__account_profile")
        if self.request.user.is_superuser or self._is_super_admin():
            return qs.annotate(
                can_edit=Value(True, output_field=BooleanField()),
                can_delete=Value(True, output_field=BooleanField()),
            )
        admin_membership = FarmMembership.objects.filter(
            farm_id=OuterRef("farm_id"),
            user=self.request.user,
            role=FarmMembership.Role.FARM_ADMIN,
        )
        manager_membership = FarmMembership.objects.filter(
            farm_id=OuterRef("farm_id"),
            user=self.request.user,
            role__in=(FarmMembership.Role.FARM_ADMIN, FarmMembership.Role.FARM_MANAGER),
        )
        return qs.filter(farm__in=self.get_accessible_farms()).annotate(
            can_edit=Case(
                When(farm__owner=self.request.user, then=Value(True)),
                default=Exists(manager_membership),
                output_field=BooleanField(),
            ),
            can_delete=Case(
                When(farm__owner=self.request.user, then=Value(True)),
                default=Exists(admin_membership),
                output_field=BooleanField(),
            ),
        )

    def get_serializer(self, *args, **kwargs):
        serializer = super().get_serializer(*args, **kwargs)
        if getattr(self, "swagger_fake_view", False):
            return serializer
        inst = getattr(serializer, "child", serializer)
        accessible = self.get_accessible_farms()
        inst.fields["farm"].queryset = accessible
        inst.fields["crop"].queryset = Crop.objects.filter(farm__in=accessible)
        return serializer

    def perform_create(self, serializer):
        farm = serializer.validated_data["farm"]
        self.check_object_permissions(self.request, farm)
        activity = serializer.save(created_by=self.request.user)
        serializer.instance = self.get_queryset().get(pk=activity.pk)

    def perform_update(self, serializer):
        farm = serializer.validated_data.get("farm", serializer.instance.farm)
        self.check_object_permissions(self.request, farm)
        activity = serializer.save()
        serializer.instance = self.get_queryset().get(pk=activity.pk)

    @action(detail=True, methods=["get"], url_path="attachment")
    def attachment(self, request, pk=None):
        activity = self.get_object()
        return _private_file_response(activity.attachment, inline=True)
