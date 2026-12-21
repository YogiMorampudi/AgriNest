from rest_framework import serializers

from apps.farms.models import Farm
from .models import Crop


class CropSerializer(serializers.ModelSerializer):
    farm = serializers.PrimaryKeyRelatedField(queryset=Farm.objects.none())
    farm_name = serializers.CharField(source="farm.name", read_only=True)
    can_manage = serializers.BooleanField(read_only=True)

    class Meta:
        model = Crop
        fields = (
            "id",
            "farm",
            "farm_name",
            "can_manage",
            "name",
            "variety",
            "area_acres",
            "planted_on",
            "expected_harvest_on",
            "status",
            "notes",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "farm_name", "can_manage", "created_at", "updated_at")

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
        return attrs
