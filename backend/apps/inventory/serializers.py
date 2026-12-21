from rest_framework import serializers

from apps.crops.models import Crop
from apps.farms.models import Farm
from .models import InventoryItem, StockTransaction


class InventoryItemSerializer(serializers.ModelSerializer):
    farm = serializers.PrimaryKeyRelatedField(queryset=Farm.objects.none())
    farm_name = serializers.CharField(source="farm.name", read_only=True)
    category_label = serializers.CharField(source="get_category_display", read_only=True)
    is_low_stock = serializers.BooleanField(read_only=True)
    expiry_status = serializers.CharField(read_only=True)
    total_value = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    can_manage = serializers.BooleanField(read_only=True, default=False)
    can_delete = serializers.BooleanField(read_only=True, default=False)
    transaction_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = InventoryItem
        fields = (
            "id",
            "farm",
            "farm_name",
            "name",
            "category",
            "category_label",
            "sku",
            "quantity",
            "unit",
            "reorder_level",
            "purchase_price",
            "total_value",
            "supplier",
            "expiry_date",
            "expiry_status",
            "is_low_stock",
            "storage_location",
            "notes",
            "can_manage",
            "can_delete",
            "transaction_count",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "farm_name",
            "category_label",
            "total_value",
            "expiry_status",
            "is_low_stock",
            "can_manage",
            "can_delete",
            "transaction_count",
            "created_at",
            "updated_at",
        )


class StockTransactionSerializer(serializers.ModelSerializer):
    item_name = serializers.CharField(source="item.name", read_only=True)
    unit = serializers.CharField(source="item.unit", read_only=True)
    farm_name = serializers.CharField(source="farm.name", read_only=True)
    crop = serializers.PrimaryKeyRelatedField(
        queryset=Crop.objects.none(),
        required=False,
        allow_null=True,
    )
    crop_name = serializers.CharField(source="crop.name", read_only=True, default="")
    transaction_type_label = serializers.CharField(source="get_transaction_type_display", read_only=True)
    recorded_by_name = serializers.SerializerMethodField()

    class Meta:
        model = StockTransaction
        fields = (
            "id",
            "item",
            "item_name",
            "unit",
            "farm",
            "farm_name",
            "crop",
            "crop_name",
            "transaction_type",
            "transaction_type_label",
            "quantity",
            "unit_price",
            "supplier",
            "performed_on",
            "notes",
            "recorded_by_name",
            "created_at",
        )
        read_only_fields = (
            "id",
            "item",
            "item_name",
            "unit",
            "farm",
            "farm_name",
            "crop_name",
            "transaction_type_label",
            "recorded_by_name",
            "created_at",
        )

    def get_recorded_by_name(self, obj):
        if not obj.recorded_by:
            return "System"
        profile = getattr(obj.recorded_by, "account_profile", None)
        if profile and profile.full_name:
            return profile.full_name
        full = " ".join(p for p in (obj.recorded_by.first_name, obj.recorded_by.last_name) if p)
        return full or obj.recorded_by.username
