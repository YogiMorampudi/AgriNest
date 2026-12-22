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
        CONFIRMED = "confirmed", "Confirmed"
        READY = "ready", "Ready for Pickup / Delivery"
        COMPLETED = "completed", "Completed"
        CANCELLED = "cancelled", "Cancelled"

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
    delivery_location = models.CharField(max_length=255, blank=True)
    contact_phone = models.CharField(max_length=24, blank=True)
    notes = models.TextField(blank=True)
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
