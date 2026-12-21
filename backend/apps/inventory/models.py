import uuid
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone

from apps.farms.models import Farm


class InventoryItem(models.Model):
    class Category(models.TextChoices):
        SEED = "seed", "Seeds"
        FERTILIZER = "fertilizer", "Fertilizers"
        PESTICIDE = "pesticide", "Pesticides"
        HERBICIDE = "herbicide", "Herbicides"
        TOOL = "tool", "Tools"
        EQUIPMENT = "equipment", "Equipment"
        FUEL = "fuel", "Fuel & Lubricants"
        PACKAGING = "packaging", "Packaging"
        OTHER = "other", "Other"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    farm = models.ForeignKey(Farm, on_delete=models.CASCADE, related_name="inventory_items")
    name = models.CharField(max_length=150)
    category = models.CharField(
        max_length=24,
        choices=Category.choices,
        default=Category.OTHER,
        db_index=True,
    )
    sku = models.CharField(max_length=64, blank=True)
    quantity = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=(MinValueValidator(Decimal("0.00")),),
    )
    unit = models.CharField(max_length=32, default="kg")
    reorder_level = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=(MinValueValidator(Decimal("0.00")),),
    )
    purchase_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        validators=(MinValueValidator(Decimal("0.00")),),
    )
    supplier = models.CharField(max_length=150, blank=True)
    expiry_date = models.DateField(null=True, blank=True, db_index=True)
    storage_location = models.CharField(max_length=120, blank=True)
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_inventory_items",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("name", "farm__name")
        indexes = (
            models.Index(fields=("farm", "category")),
            models.Index(fields=("farm", "expiry_date")),
            models.Index(fields=("farm", "quantity")),
        )

    @property
    def is_low_stock(self) -> bool:
        return self.quantity <= self.reorder_level and self.reorder_level > 0

    @property
    def expiry_status(self) -> str:
        if not self.expiry_date:
            return "none"
        today = timezone.localdate()
        if self.expiry_date < today:
            return "expired"
        if self.expiry_date <= today + timedelta(days=30):
            return "expiring_soon"
        return "ok"

    @property
    def total_value(self) -> Decimal:
        if self.purchase_price is None:
            return Decimal("0.00")
        return (self.quantity * self.purchase_price).quantize(Decimal("0.01"))

    def __str__(self):
        return f"{self.name} · {self.farm.name}"


class StockTransaction(models.Model):
    class TransactionType(models.TextChoices):
        PURCHASE = "purchase", "Purchase (Stock In)"
        USAGE = "usage", "Usage (Stock Out)"
        RETURN = "return", "Return (Stock In)"
        WASTE = "waste", "Waste / Expired (Stock Out)"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    item = models.ForeignKey(
        InventoryItem,
        on_delete=models.CASCADE,
        related_name="transactions",
    )
    farm = models.ForeignKey(Farm, on_delete=models.CASCADE, related_name="stock_transactions")
    crop = models.ForeignKey(
        "crops.Crop",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="stock_transactions",
    )
    transaction_type = models.CharField(
        max_length=16,
        choices=TransactionType.choices,
        db_index=True,
    )
    quantity = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=(MinValueValidator(Decimal("0.01")),),
    )
    unit_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        validators=(MinValueValidator(Decimal("0.00")),),
    )
    supplier = models.CharField(max_length=150, blank=True)
    performed_on = models.DateField(db_index=True)
    notes = models.TextField(blank=True)
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="stock_transactions",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-performed_on", "-created_at")
        indexes = (
            models.Index(fields=("item", "-performed_on")),
            models.Index(fields=("farm", "-performed_on")),
        )

    def __str__(self):
        return f"{self.transaction_type} {self.quantity} · {self.item.name}"
