from rest_framework import serializers

from apps.core.uploads import validate_image_upload
from apps.farms.models import Farm
from .models import Crop, CropStageLog


class CropStageLogSerializer(serializers.ModelSerializer):
    stage_label = serializers.CharField(source="get_stage_display", read_only=True)
    health_status_label = serializers.CharField(source="get_health_status_display", read_only=True)
    recorded_by_name = serializers.SerializerMethodField()
    has_photo = serializers.SerializerMethodField()

    class Meta:
        model = CropStageLog
        fields = (
            "id",
            "crop",
            "stage",
            "stage_label",
            "observed_on",
            "plant_count",
            "health_status",
            "health_status_label",
            "notes",
            "photo",
            "has_photo",
            "recorded_by_name",
            "created_at",
        )
        read_only_fields = (
            "id",
            "crop",
            "stage_label",
            "health_status_label",
            "has_photo",
            "recorded_by_name",
            "created_at",
        )
        extra_kwargs = {
            "photo": {"write_only": True, "required": False, "allow_null": True},
        }

    def get_recorded_by_name(self, obj):
        if not obj.recorded_by:
            return "System"
        profile = getattr(obj.recorded_by, "account_profile", None)
        if profile and profile.full_name:
            return profile.full_name
        full = " ".join(p for p in (obj.recorded_by.first_name, obj.recorded_by.last_name) if p)
        return full or obj.recorded_by.username

    def get_has_photo(self, obj):
        return bool(obj.photo)

    def validate_photo(self, value):
        if value is not None:
            validate_image_upload(value)
        return value


class CropSerializer(serializers.ModelSerializer):
    farm = serializers.PrimaryKeyRelatedField(queryset=Farm.objects.none())
    farm_name = serializers.CharField(source="farm.name", read_only=True)
    category_label = serializers.CharField(source="get_category_display", read_only=True)
    growth_stage_label = serializers.CharField(source="get_growth_stage_display", read_only=True)
    can_manage = serializers.BooleanField(read_only=True)
    has_photo = serializers.SerializerMethodField()
    stage_log_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Crop
        fields = (
            "id",
            "farm",
            "farm_name",
            "can_manage",
            "name",
            "category",
            "category_label",
            "variety",
            "area_acres",
            "plant_count",
            "planted_on",
            "expected_harvest_on",
            "status",
            "growth_stage",
            "growth_stage_label",
            "photo",
            "has_photo",
            "stage_log_count",
            "notes",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "farm_name",
            "category_label",
            "growth_stage_label",
            "can_manage",
            "has_photo",
            "stage_log_count",
            "created_at",
            "updated_at",
        )
        extra_kwargs = {
            "photo": {"write_only": True, "required": False, "allow_null": True},
        }

    def get_has_photo(self, obj):
        return bool(obj.photo)

    def validate_photo(self, value):
        if value is not None:
            validate_image_upload(value)
        return value

    def validate(self, attrs):
        planted_on = attrs.get("planted_on", getattr(self.instance, "planted_on", None))
        expected_harvest_on = attrs.get(
            "expected_harvest_on",
            getattr(self.instance, "expected_harvest_on", None),
        )
        if planted_on and expected_harvest_on and expected_harvest_on < planted_on:
            raise serializers.ValidationError(
                {"expected_harvest_on": "Expected harvest must be on or after the planting date."}
            )
        farm = attrs.get("farm", getattr(self.instance, "farm", None))
        area_acres = attrs.get("area_acres", getattr(self.instance, "area_acres", None))
        if farm is not None and area_acres is not None and area_acres > farm.land_area_acres:
            raise serializers.ValidationError(
                {"area_acres": f"Crop area cannot exceed {farm.name}'s total area ({farm.land_area_acres} acres)."}
            )
        return attrs
