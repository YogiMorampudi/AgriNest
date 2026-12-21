import uuid
from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models

from apps.core.uploads import (
    crop_photo_upload_path,
    crop_stage_photo_upload_path,
    validate_image_upload,
)
from apps.farms.models import Farm


class Crop(models.Model):
    class Category(models.TextChoices):
        VEGETABLE = "vegetable", "Vegetable"
        FRUIT = "fruit", "Fruit / Orchard"
        GRAIN = "grain", "Grain / Cereal"
        LEGUME = "legume", "Legume / Pulse"
        OILSEED = "oilseed", "Oilseed"
        SPICE = "spice", "Spice"
        CASH_CROP = "cash_crop", "Cash Crop"
        PLANTATION = "plantation", "Plantation / Tree Crop"
        HERB = "herb", "Herb"
        FLOWER = "flower", "Flower / Floriculture"
        FODDER = "fodder", "Fodder"
        OTHER = "other", "Other"

    class Status(models.TextChoices):
        PLANNED = "planned", "Planned"
        ACTIVE = "active", "Active"
        HARVESTED = "harvested", "Harvested"

    class GrowthStage(models.TextChoices):
        SEED_PREP = "seed_prep", "Seed Preparation"
        GERMINATION = "germination", "Germination"
        SEEDLING = "seedling", "Seedling / Nursery"
        VEGETATIVE = "vegetative", "Vegetative Growth"
        FLOWERING = "flowering", "Flowering"
        FRUITING = "fruiting", "Fruiting / Grain Fill"
        MATURITY = "maturity", "Maturity / Ripening"
        HARVESTED = "harvested", "Harvested"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    farm = models.ForeignKey(Farm, on_delete=models.CASCADE, related_name="crops")
    name = models.CharField(max_length=120)
    category = models.CharField(
        max_length=24,
        choices=Category.choices,
        default=Category.OTHER,
        db_index=True,
    )
    variety = models.CharField(max_length=120, blank=True)
    area_acres = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=(MinValueValidator(Decimal("0.01")),),
    )
    plant_count = models.PositiveIntegerField(null=True, blank=True)
    planted_on = models.DateField(null=True, blank=True)
    expected_harvest_on = models.DateField(null=True, blank=True)
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.PLANNED,
        db_index=True,
    )
    growth_stage = models.CharField(
        max_length=24,
        choices=GrowthStage.choices,
        default=GrowthStage.SEED_PREP,
        db_index=True,
    )
    photo = models.FileField(
        upload_to=crop_photo_upload_path,
        blank=True,
        null=True,
        validators=(validate_image_upload,),
    )
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("name", "farm__name")
        indexes = (
            models.Index(fields=("farm", "status")),
            models.Index(fields=("farm", "category")),
            models.Index(fields=("farm", "growth_stage")),
        )

    def __str__(self):
        return f"{self.name} · {self.farm.name}"


class CropStageLog(models.Model):
    class HealthStatus(models.TextChoices):
        HEALTHY = "healthy", "Healthy"
        WATCH = "watch", "Needs Watch"
        STRESSED = "stressed", "Stressed"
        DISEASED = "diseased", "Pest / Disease"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    crop = models.ForeignKey(Crop, on_delete=models.CASCADE, related_name="stage_logs")
    stage = models.CharField(max_length=24, choices=Crop.GrowthStage.choices)
    observed_on = models.DateField(db_index=True)
    plant_count = models.PositiveIntegerField(null=True, blank=True)
    health_status = models.CharField(
        max_length=16,
        choices=HealthStatus.choices,
        default=HealthStatus.HEALTHY,
    )
    notes = models.TextField(blank=True)
    photo = models.FileField(
        upload_to=crop_stage_photo_upload_path,
        blank=True,
        null=True,
        validators=(validate_image_upload,),
    )
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="crop_stage_logs",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-observed_on", "-created_at")
        indexes = (models.Index(fields=("crop", "-observed_on")),)

    def __str__(self):
        return f"{self.crop.name} · {self.stage} ({self.observed_on})"
