from django.utils import timezone
from rest_framework import serializers

from apps.core.uploads import validate_image_upload
from apps.crops.models import Crop
from apps.farms.models import Farm
from .models import (
    DevicePushToken,
    ListingEnquiry,
    ListingReport,
    MarketplaceNotification,
    OrderStatusHistory,
    ProduceListing,
    ProduceOrder,
    SavedListing,
)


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


class OrderStatusHistorySerializer(serializers.ModelSerializer):
    to_status_label = serializers.SerializerMethodField()
    changed_by_name = serializers.SerializerMethodField()

    class Meta:
        model = OrderStatusHistory
        fields = (
            "id",
            "from_status",
            "to_status",
            "to_status_label",
            "changed_by_name",
            "note",
            "created_at",
        )
        read_only_fields = fields

    def get_to_status_label(self, obj):
        return dict(ProduceOrder.Status.choices).get(obj.to_status, obj.to_status.title())

    def get_changed_by_name(self, obj):
        return _user_display_name(obj.changed_by) if obj.changed_by else "System"


class ProduceOrderSerializer(serializers.ModelSerializer):
    listing_title = serializers.CharField(source="listing.title", read_only=True)
    listing_unit = serializers.CharField(source="listing.unit", read_only=True)
    listing_location = serializers.CharField(source="listing.location_name", read_only=True)
    listing_available_quantity = serializers.DecimalField(
        source="listing.quantity_available",
        max_digits=12,
        decimal_places=2,
        read_only=True,
    )
    buyer_name = serializers.SerializerMethodField()
    buyer_email = serializers.EmailField(source="buyer.email", read_only=True)
    seller_name = serializers.SerializerMethodField()
    seller_email = serializers.EmailField(source="seller.email", read_only=True)
    seller_phone = serializers.SerializerMethodField()
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    payment_method_label = serializers.CharField(source="get_payment_method_display", read_only=True)
    payment_status_label = serializers.CharField(source="get_payment_status_display", read_only=True)
    user_role = serializers.SerializerMethodField()
    allowed_next_statuses = serializers.SerializerMethodField()
    status_history = OrderStatusHistorySerializer(many=True, read_only=True)
    pickup_otp = serializers.SerializerMethodField()
    has_pickup_otp = serializers.SerializerMethodField()
    listing_latitude = serializers.FloatField(source="listing.latitude", read_only=True)
    listing_longitude = serializers.FloatField(source="listing.longitude", read_only=True)

    class Meta:
        model = ProduceOrder
        fields = (
            "id",
            "listing",
            "listing_title",
            "listing_unit",
            "listing_location",
            "listing_latitude",
            "listing_longitude",
            "listing_available_quantity",
            "buyer",
            "buyer_name",
            "buyer_email",
            "seller",
            "seller_name",
            "seller_email",
            "seller_phone",
            "user_role",
            "quantity",
            "unit_price",
            "total_price",
            "discount_amount",
            "final_payable_amount",
            "payment_method",
            "payment_method_label",
            "payment_status",
            "payment_status_label",
            "razorpay_order_id",
            "razorpay_payment_id",
            "payment_failure_reason",
            "paid_at",
            "status",
            "status_label",
            "inventory_deducted",
            "rejection_reason",
            "status_note",
            "delivery_location",
            "contact_phone",
            "notes",
            "pickup_date",
            "pickup_time_slot",
            "pickup_otp",
            "has_pickup_otp",
            "pickup_verified_at",
            "refund_id",
            "refund_amount",
            "refund_reason",
            "refunded_at",
            "allowed_next_statuses",
            "status_history",
            "approved_at",
            "rejected_at",
            "processing_at",
            "ready_at",
            "shipped_at",
            "delivered_at",
            "cancelled_at",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "listing_title",
            "listing_unit",
            "listing_location",
            "listing_latitude",
            "listing_longitude",
            "listing_available_quantity",
            "buyer",
            "buyer_name",
            "buyer_email",
            "seller",
            "seller_name",
            "seller_email",
            "seller_phone",
            "user_role",
            "unit_price",
            "total_price",
            "discount_amount",
            "final_payable_amount",
            "payment_method_label",
            "payment_status",
            "payment_status_label",
            "razorpay_order_id",
            "razorpay_payment_id",
            "payment_failure_reason",
            "paid_at",
            "status",
            "status_label",
            "inventory_deducted",
            "rejection_reason",
            "status_note",
            "pickup_otp",
            "has_pickup_otp",
            "pickup_verified_at",
            "refund_id",
            "refund_amount",
            "refund_reason",
            "refunded_at",
            "allowed_next_statuses",
            "status_history",
            "approved_at",
            "rejected_at",
            "processing_at",
            "ready_at",
            "shipped_at",
            "delivered_at",
            "cancelled_at",
            "created_at",
            "updated_at",
        )

    def get_buyer_name(self, obj):
        return _user_display_name(obj.buyer)

    def get_seller_name(self, obj):
        return _user_display_name(obj.seller)

    def get_seller_phone(self, obj):
        profile = getattr(obj.seller, "account_profile", None)
        return profile.mobile_number if profile else ""

    def get_user_role(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return ""
        return "seller" if obj.seller_id == request.user.pk else "buyer"

    def get_pickup_otp(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return ""
        if (
            obj.buyer_id != request.user.pk
            or obj.pickup_verified_at is not None
            or obj.status in (
                ProduceOrder.Status.REJECTED,
                ProduceOrder.Status.CANCELLED,
                ProduceOrder.Status.DELIVERED,
            )
        ):
            return ""
        return obj.pickup_otp or ""

    def get_has_pickup_otp(self, obj):
        return (
            bool(obj.pickup_otp)
            and obj.pickup_verified_at is None
            and obj.status not in (
                ProduceOrder.Status.REJECTED,
                ProduceOrder.Status.CANCELLED,
                ProduceOrder.Status.DELIVERED,
            )
        )

    def validate_pickup_date(self, value):
        if value is not None and value < timezone.localdate():
            raise serializers.ValidationError("Pickup date cannot be in the past.")
        return value

    def get_allowed_next_statuses(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return []
        is_seller = obj.seller_id == request.user.pk or request.user.is_superuser
        is_buyer = obj.buyer_id == request.user.pk
        allowed = ProduceOrder.ALLOWED_TRANSITIONS.get(obj.status, set())
        if is_seller:
            if obj.status == ProduceOrder.Status.PENDING:
                return [ProduceOrder.Status.ACCEPTED, ProduceOrder.Status.REJECTED]
            order_seq = [
                ProduceOrder.Status.PROCESSING,
                ProduceOrder.Status.READY,
                ProduceOrder.Status.SHIPPED,
                ProduceOrder.Status.DELIVERED,
                ProduceOrder.Status.CANCELLED,
            ]
            return [s for s in order_seq if s in allowed]
        if is_buyer and obj.status == ProduceOrder.Status.PENDING:
            return [ProduceOrder.Status.CANCELLED]
        return []


class OrderStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=ProduceOrder.Status.choices)
    rejection_reason = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    note = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")


class VerifyPaymentSerializer(serializers.Serializer):
    razorpay_order_id = serializers.CharField(max_length=64)
    razorpay_payment_id = serializers.CharField(max_length=64)
    razorpay_signature = serializers.CharField(max_length=128)


class PaymentFailedSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=300, required=False, allow_blank=True, default="Payment was cancelled or failed.")


class VerifyPickupOtpSerializer(serializers.Serializer):
    otp = serializers.RegexField(
        regex=r"^\d{6}$",
        error_messages={"invalid": "Enter a valid 6-digit pickup OTP."},
    )


class OrderRefundSerializer(serializers.Serializer):
    amount = serializers.DecimalField(
        max_digits=14,
        decimal_places=2,
        required=False,
        allow_null=True,
    )
    reason = serializers.CharField(
        max_length=300,
        required=False,
        allow_blank=True,
        default="Seller issued refund.",
    )


class MarketplaceNotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = MarketplaceNotification
        fields = (
            "id",
            "order",
            "notification_type",
            "title",
            "message",
            "is_read",
            "created_at",
        )
        read_only_fields = fields


class DevicePushTokenSerializer(serializers.Serializer):
    token = serializers.CharField(max_length=255, trim_whitespace=True)
    platform = serializers.ChoiceField(
        choices=DevicePushToken.Platform.choices,
        default=DevicePushToken.Platform.ANDROID,
    )
    device_name = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")

    def validate_token(self, value):
        cleaned = value.strip()
        if not (
            (cleaned.startswith("ExponentPushToken[") or cleaned.startswith("ExpoPushToken["))
            and cleaned.endswith("]")
        ):
            raise serializers.ValidationError("Invalid Expo push token format.")
        return cleaned


class ListingEnquirySerializer(serializers.ModelSerializer):
    listing_title = serializers.CharField(source="listing.title", read_only=True)
    sender_name = serializers.SerializerMethodField()
    recipient_name = serializers.SerializerMethodField()
    is_recipient = serializers.SerializerMethodField()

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
            "is_recipient",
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
            "is_recipient",
            "reply",
            "replied_at",
            "created_at",
        )

    def get_sender_name(self, obj):
        return _user_display_name(obj.sender)

    def get_recipient_name(self, obj):
        return _user_display_name(obj.recipient)

    def get_is_recipient(self, obj):
        request = self.context.get("request")
        return bool(request and request.user.is_authenticated and obj.recipient_id == request.user.pk)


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
