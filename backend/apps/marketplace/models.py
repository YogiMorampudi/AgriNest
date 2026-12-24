import uuid
from decimal import Decimal

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from apps.core.uploads import marketplace_photo_upload_path, validate_image_upload
from apps.crops.models import Crop
from apps.farms.models import Farm


class ProduceListing(models.Model):
    class Category(models.TextChoices):
        VEGETABLE = "vegetable", "Vegetables"
        FRUIT = "fruit", "Fruits"
        FLOWER = "flower", "Flowers"
        GRAIN = "grain", "Grains"
        PULSE = "pulse", "Pulses"
        SEED = "seed", "Seeds"
        PLANT = "plant", "Plants"
        CROP = "crop", "Crops"
        SPICE = "spice", "Spices"
        HERB = "herb", "Herbs"
        OTHER = "other", "Other"

    class AvailabilityStatus(models.TextChoices):
        AVAILABLE = "available", "Available"
        LOW_STOCK = "low_stock", "Low Stock"
        SOLD_OUT = "sold_out", "Sold Out"
        PAUSED = "paused", "Paused"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    seller = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="produce_listings",
    )
    farm = models.ForeignKey(
        Farm,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="marketplace_listings",
    )
    crop = models.ForeignKey(
        Crop,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="marketplace_listings",
    )
    title = models.CharField(max_length=150)
    category = models.CharField(
        max_length=24,
        choices=Category.choices,
        default=Category.VEGETABLE,
        db_index=True,
    )
    variety = models.CharField(max_length=120, blank=True)
    description = models.TextField(blank=True)
    price_per_unit = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=(MinValueValidator(Decimal("0.01")),),
    )
    unit = models.CharField(max_length=32, default="kg")
    quantity_available = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=(MinValueValidator(Decimal("0.00")),),
    )
    min_order_quantity = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("1.00"),
        validators=(MinValueValidator(Decimal("0.01")),),
    )
    is_organic = models.BooleanField(default=False, db_index=True)
    availability_status = models.CharField(
        max_length=16,
        choices=AvailabilityStatus.choices,
        default=AvailabilityStatus.AVAILABLE,
        db_index=True,
    )
    available_from = models.DateField(null=True, blank=True)
    location_name = models.CharField(max_length=180, db_index=True)
    district = models.CharField(max_length=100, blank=True)
    state = models.CharField(max_length=100, blank=True)
    country = models.CharField(max_length=100, blank=True, db_index=True)
    postal_code = models.CharField(max_length=16, blank=True, db_index=True)
    latitude = models.FloatField(
        null=True,
        blank=True,
        validators=(MinValueValidator(-90.0), MaxValueValidator(90.0)),
    )
    longitude = models.FloatField(
        null=True,
        blank=True,
        validators=(MinValueValidator(-180.0), MaxValueValidator(180.0)),
    )
    photo = models.FileField(
        upload_to=marketplace_photo_upload_path,
        blank=True,
        null=True,
        validators=(validate_image_upload,),
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-created_at",)
        indexes = (
            models.Index(fields=("availability_status", "category")),
            models.Index(fields=("seller", "-created_at")),
            models.Index(fields=("latitude", "longitude")),
        )

    def __str__(self):
        return f"{self.title} ({self.location_name})"


class ProduceOrder(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        ACCEPTED = "accepted", "Accepted"
        REJECTED = "rejected", "Rejected"
        PROCESSING = "processing", "Processing"
        READY = "ready", "Ready"
        SHIPPED = "shipped", "Shipped"
        DELIVERED = "delivered", "Delivered"
        CANCELLED = "cancelled", "Cancelled"

    class PaymentMethod(models.TextChoices):
        ONLINE_UPI = "online_upi", "Online / UPI"
        PAY_AT_PICKUP = "pay_at_pickup", "Pay at Pickup"

    class PaymentStatus(models.TextChoices):
        PENDING = "pending", "Payment Pending"
        PAID = "paid", "Paid"
        FAILED = "failed", "Failed"
        REFUNDED = "refunded", "Refunded"

    ALLOWED_TRANSITIONS = {
        Status.PENDING: {Status.ACCEPTED, Status.REJECTED, Status.CANCELLED},
        Status.ACCEPTED: {Status.PROCESSING, Status.READY, Status.CANCELLED},
        Status.PROCESSING: {Status.READY, Status.SHIPPED, Status.CANCELLED},
        Status.READY: {Status.SHIPPED, Status.DELIVERED, Status.CANCELLED},
        Status.SHIPPED: {Status.DELIVERED},
        Status.REJECTED: set(),
        Status.DELIVERED: set(),
        Status.CANCELLED: set(),
    }

    STATUS_TIMESTAMP_FIELDS = {
        Status.ACCEPTED: "approved_at",
        Status.REJECTED: "rejected_at",
        Status.PROCESSING: "processing_at",
        Status.READY: "ready_at",
        Status.SHIPPED: "shipped_at",
        Status.DELIVERED: "delivered_at",
        Status.CANCELLED: "cancelled_at",
    }

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    listing = models.ForeignKey(
        ProduceListing,
        on_delete=models.PROTECT,
        related_name="orders",
    )
    buyer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="placed_orders",
    )
    seller = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="received_orders",
    )
    quantity = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=(MinValueValidator(Decimal("0.01")),),
    )
    unit_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=(MinValueValidator(Decimal("0.01")),),
    )
    total_price = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        validators=(MinValueValidator(Decimal("0.01")),),
    )
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
    )
    payment_method = models.CharField(
        max_length=20,
        choices=PaymentMethod.choices,
        default=PaymentMethod.ONLINE_UPI,
        db_index=True,
    )
    payment_status = models.CharField(
        max_length=16,
        choices=PaymentStatus.choices,
        default=PaymentStatus.PENDING,
        db_index=True,
    )
    discount_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    final_payable_amount = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    razorpay_order_id = models.CharField(max_length=64, blank=True, db_index=True)
    razorpay_payment_id = models.CharField(max_length=64, blank=True)
    razorpay_signature = models.CharField(max_length=128, blank=True)
    payment_failure_reason = models.CharField(max_length=300, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    payment_confirmed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="confirmed_order_payments",
    )
    inventory_deducted = models.BooleanField(default=False)
    rejection_reason = models.TextField(max_length=500, blank=True)
    status_note = models.CharField(max_length=300, blank=True)
    delivery_location = models.CharField(max_length=255, blank=True)
    contact_phone = models.CharField(max_length=24, blank=True)
    notes = models.TextField(blank=True)
    pickup_date = models.DateField(null=True, blank=True)
    pickup_time_slot = models.CharField(max_length=40, blank=True)
    pickup_otp = models.CharField(max_length=8, blank=True)
    pickup_otp_attempts = models.PositiveSmallIntegerField(default=0)
    pickup_verified_at = models.DateTimeField(null=True, blank=True)
    pickup_verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="verified_pickup_orders",
    )
    refund_id = models.CharField(max_length=64, blank=True)
    refund_amount = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    refund_reason = models.CharField(max_length=300, blank=True)
    refunded_at = models.DateTimeField(null=True, blank=True)
    approved_at = models.DateTimeField(null=True, blank=True)
    rejected_at = models.DateTimeField(null=True, blank=True)
    processing_at = models.DateTimeField(null=True, blank=True)
    ready_at = models.DateTimeField(null=True, blank=True)
    shipped_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-created_at",)
        indexes = (
            models.Index(fields=("buyer", "-created_at")),
            models.Index(fields=("seller", "-created_at")),
            models.Index(fields=("status", "-created_at")),
        )

    def __str__(self):
        return f"Order {self.id} · {self.listing.title} ({self.status})"


class OrderStatusHistory(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.ForeignKey(
        ProduceOrder,
        on_delete=models.CASCADE,
        related_name="status_history",
    )
    from_status = models.CharField(max_length=16, blank=True)
    to_status = models.CharField(max_length=16)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="order_status_changes",
    )
    note = models.TextField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("created_at",)
        indexes = (models.Index(fields=("order", "created_at")),)

    def __str__(self):
        return f"{self.order_id}: {self.from_status or 'new'} -> {self.to_status}"


class MarketplaceNotification(models.Model):
    class Type(models.TextChoices):
        ORDER_REQUEST = "order_request", "Order Request"
        ORDER_STATUS = "order_status", "Order Status Update"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="marketplace_notifications",
    )
    order = models.ForeignKey(
        ProduceOrder,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="notifications",
    )
    notification_type = models.CharField(
        max_length=32,
        choices=Type.choices,
        default=Type.ORDER_STATUS,
        db_index=True,
    )
    title = models.CharField(max_length=160)
    message = models.TextField(max_length=600)
    is_read = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at",)
        indexes = (models.Index(fields=("recipient", "is_read", "-created_at")),)

    def __str__(self):
        return f"{self.title} -> {self.recipient_id}"


class DevicePushToken(models.Model):
    class Platform(models.TextChoices):
        ANDROID = "android", "Android"
        IOS = "ios", "iOS"
        WEB = "web", "Web"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="push_tokens",
    )
    token = models.CharField(max_length=255, unique=True)
    platform = models.CharField(
        max_length=16,
        choices=Platform.choices,
        default=Platform.ANDROID,
    )
    device_name = models.CharField(max_length=120, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-updated_at",)
        indexes = (models.Index(fields=("user", "is_active")),)

    def __str__(self):
        return f"{self.platform} token for {self.user_id}"


class SavedListing(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="saved_listings",
    )
    listing = models.ForeignKey(
        ProduceListing,
        on_delete=models.CASCADE,
        related_name="saved_by",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = (
            models.UniqueConstraint(fields=("user", "listing"), name="unique_saved_listing"),
        )
        ordering = ("-created_at",)


class ListingEnquiry(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    listing = models.ForeignKey(
        ProduceListing,
        on_delete=models.CASCADE,
        related_name="enquiries",
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="sent_enquiries",
    )
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="received_enquiries",
    )
    message = models.TextField(max_length=1000)
    reply = models.TextField(max_length=1000, blank=True)
    replied_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at",)
        indexes = (
            models.Index(fields=("recipient", "-created_at")),
            models.Index(fields=("sender", "-created_at")),
        )


class ListingReport(models.Model):
    class Status(models.TextChoices):
        OPEN = "open", "Open"
        DISMISSED = "dismissed", "Dismissed"
        ACTIONED = "actioned", "Listing Paused / Actioned"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    listing = models.ForeignKey(
        ProduceListing,
        on_delete=models.CASCADE,
        related_name="reports",
    )
    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="listing_reports",
    )
    reason = models.CharField(max_length=120)
    details = models.TextField(max_length=1000, blank=True)
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.OPEN,
        db_index=True,
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_reports",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-created_at",)
        indexes = (models.Index(fields=("status", "-created_at")),)
