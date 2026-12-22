from rest_framework import serializers

from apps.core.uploads import validate_image_upload
from apps.crops.models import Crop
from apps.farms.models import Farm
from .models import ListingEnquiry, ListingReport, ProduceListing, ProduceOrder, SavedListing


def _user_display_name(user) -> str:
    profile = getattr(user, "account_profile", None)
    if profile and profile.full_name:
        return profile.full_name
    full = " ".join(p for p in (user.first_name, user.last_name) if p)
    return full or user.username


class ProduceListingSerializer(serializers.ModelSerializer):
    seller_id = serializers.IntegerField(read_only=True)
    seller_name = serializers.SerializerMethodField()
    category_label = serializers.CharField(source="get_category_display", read_only=True)
    availability_status_label = serializers.CharField(source="get_availability_status_display", read_only=True)
    farm_name = serializers.CharField(source="farm.name", read_only=True, default="")
    crop_name = serializers.CharField(source="crop.name", read_only=True, default="")
    farm = serializers.PrimaryKeyRelatedField(queryset=Farm.objects.none(), required=False, allow_null=True)
    crop = serializers.PrimaryKeyRelatedField(queryset=Crop.objects.none(), required=False, allow_null=True)
    has_photo = serializers.SerializerMethodField()
    is_owner = serializers.SerializerMethodField()
    is_saved = serializers.SerializerMethodField()
    distance_km = serializers.SerializerMethodField()

    class Meta:
        model = ProduceListing
        fields = (
            "id",
            "seller_id",
            "seller_name",
            "is_owner",
            "is_saved",
            "farm",
            "farm_name",
            "crop",
            "crop_name",
            "title",
            "category",
            "category_label",
            "variety",
            "description",
            "price_per_unit",
            "unit",
            "quantity_available",
            "min_order_quantity",
            "is_organic",
            "availability_status",
            "availability_status_label",
            "available_from",
            "location_name",
            "district",
            "state",
            "country",
            "postal_code",
            "latitude",
            "longitude",
            "distance_km",
            "photo",
            "has_photo",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "seller_id",
            "seller_name",
            "is_owner",
            "is_saved",
            "farm_name",
            "crop_name",
            "category_label",
            "availability_status_label",
            "distance_km",
            "has_photo",
            "created_at",
            "updated_at",
        )
        extra_kwargs = {
            "photo": {"write_only": True, "required": False, "allow_null": True},
        }

    def get_seller_name(self, obj):
        return _user_display_name(obj.seller)

    def get_has_photo(self, obj):
        return bool(obj.photo)

    def get_is_owner(self, obj):
        request = self.context.get("request")
        return bool(request and request.user.is_authenticated and obj.seller_id == request.user.pk)

    def get_is_saved(self, obj):
        saved_ids = self.context.get("saved_ids")
        if saved_ids is not None:
            return obj.pk in saved_ids
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return False
        return SavedListing.objects.filter(user=request.user, listing=obj).exists()

    def get_distance_km(self, obj):
        val = getattr(obj, "_distance_km", None)
        return round(val, 1) if val is not None else None

    def validate_photo(self, value):
        if value is not None:
            validate_image_upload(value)
        return value

    def validate(self, attrs):
        farm = attrs.get("farm", getattr(self.instance, "farm", None))
        crop = attrs.get("crop", getattr(self.instance, "crop", None))
        if crop is not None and farm is not None and crop.farm_id != farm.pk:
            raise serializers.ValidationError({"crop": "Selected crop does not belong to this farm."})
        lat = attrs.get("latitude", getattr(self.instance, "latitude", None))
        lng = attrs.get("longitude", getattr(self.instance, "longitude", None))
        if (lat is None) != (lng is None):
            raise serializers.ValidationError("Provide both latitude and longitude, or leave both blank.")
        return attrs


class ProduceOrderSerializer(serializers.ModelSerializer):
    listing_title = serializers.CharField(source="listing.title", read_only=True)
    listing_unit = serializers.CharField(source="listing.unit", read_only=True)
    listing_location = serializers.CharField(source="listing.location_name", read_only=True)
    buyer_name = serializers.SerializerMethodField()
    seller_name = serializers.SerializerMethodField()
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    user_role = serializers.SerializerMethodField()

    class Meta:
        model = ProduceOrder
        fields = (
            "id",
            "listing",
            "listing_title",
            "listing_unit",
            "listing_location",
            "buyer",
            "buyer_name",
            "seller",
            "seller_name",
            "user_role",
            "quantity",
            "unit_price",
            "total_price",
            "status",
            "status_label",
            "delivery_location",
            "contact_phone",
            "notes",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "listing_title",
            "listing_unit",
            "listing_location",
            "buyer",
            "buyer_name",
            "seller",
            "seller_name",
            "user_role",
            "unit_price",
            "total_price",
            "status_label",
            "created_at",
            "updated_at",
        )

    def get_buyer_name(self, obj):
        return _user_display_name(obj.buyer)

    def get_seller_name(self, obj):
        return _user_display_name(obj.seller)

    def get_user_role(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return ""
        return "seller" if obj.seller_id == request.user.pk else "buyer"


class OrderStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=ProduceOrder.Status.choices)


class ListingEnquirySerializer(serializers.ModelSerializer):
    listing_title = serializers.CharField(source="listing.title", read_only=True)
    sender_name = serializers.SerializerMethodField()
    recipient_name = serializers.SerializerMethodField()

    class Meta:
        model = ListingEnquiry
        fields = (
            "id",
            "listing",
            "listing_title",
            "sender",
            "sender_name",
            "recipient",
            "recipient_name",
            "message",
            "reply",
            "replied_at",
            "created_at",
        )
        read_only_fields = (
            "id",
            "listing_title",
            "sender",
            "sender_name",
            "recipient",
            "recipient_name",
            "reply",
            "replied_at",
            "created_at",
        )

    def get_sender_name(self, obj):
        return _user_display_name(obj.sender)

    def get_recipient_name(self, obj):
        return _user_display_name(obj.recipient)


class ListingReportSerializer(serializers.ModelSerializer):
    listing_title = serializers.CharField(source="listing.title", read_only=True)
    reporter_name = serializers.SerializerMethodField()
    status_label = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = ListingReport
        fields = (
            "id",
            "listing",
            "listing_title",
            "reporter",
            "reporter_name",
            "reason",
            "details",
            "status",
            "status_label",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "listing",
            "listing_title",
            "reporter",
            "reporter_name",
            "status",
            "status_label",
            "created_at",
            "updated_at",
        )

    def get_reporter_name(self, obj):
        return _user_display_name(obj.reporter)
