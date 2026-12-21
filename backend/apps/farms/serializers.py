from rest_framework import serializers

from .models import Farm


class FarmSerializer(serializers.ModelSerializer):
    owner_id = serializers.IntegerField(read_only=True)
    can_manage = serializers.BooleanField(read_only=True)

    class Meta:
        model = Farm
        fields = (
            "id",
            "owner_id",
            "can_manage",
            "name",
            "location",
            "land_area_acres",
            "soil_type",
            "irrigation_type",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "owner_id", "created_at", "updated_at")
