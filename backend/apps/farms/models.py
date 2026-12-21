import uuid
from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models

from apps.core.uploads import (
    activity_attachment_upload_path,
    farm_cover_upload_path,
    validate_activity_attachment,
    validate_image_upload,
)


class Farm(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="owned_farms",
    )
    name = models.CharField(max_length=150)
    location = models.CharField(max_length=255)
    land_area_acres = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=(MinValueValidator(Decimal("0.01")),),
    )
    soil_type = models.CharField(max_length=80, blank=True)
    water_source = models.CharField(max_length=100, blank=True)
    irrigation_type = models.CharField(max_length=80, blank=True)
    cover_image = models.FileField(
        upload_to=farm_cover_upload_path,
        blank=True,
        null=True,
        validators=(validate_image_upload,),
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("name",)
        indexes = (models.Index(fields=("owner", "name")),)

    def __str__(self):
        return self.name


class FarmMembership(models.Model):
    class Role(models.TextChoices):
        FARM_ADMIN = "farm_admin", "Farm Admin"
        FARMER = "farmer", "Farmer"
        FARM_MANAGER = "farm_manager", "Farm Manager"
        FARM_WORKER = "farm_worker", "Farm Worker"

    farm = models.ForeignKey(Farm, on_delete=models.CASCADE, related_name="memberships")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="farm_memberships",
    )
    role = models.CharField(max_length=24, choices=Role.choices)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = (
            models.UniqueConstraint(fields=("farm", "user"), name="unique_farm_member"),
        )
        indexes = (models.Index(fields=("user", "farm")),)

    def __str__(self):
        return f"{self.user_id} · {self.farm_id} · {self.role}"


class FarmActivity(models.Model):
    class ActivityType(models.TextChoices):
        PLANTING = "planting", "Planting"
        IRRIGATION = "irrigation", "Irrigation"
        FERTILIZATION = "fertilization", "Fertilization"
        PEST_CONTROL = "pest_control", "Pest Control"
        PRUNING = "pruning", "Pruning"
        WEEDING = "weeding", "Weeding"
        SCOUTING = "scouting", "Field Scouting"
        HARVEST = "harvest", "Harvest"
        SOIL_TEST = "soil_test", "Soil Test"
        MAINTENANCE = "maintenance", "Maintenance"
        NOTE = "note", "Observation / Note"
        OTHER = "other", "Other"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    farm = models.ForeignKey(Farm, on_delete=models.CASCADE, related_name="activities")
    crop = models.ForeignKey(
        "crops.Crop",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="activities",
    )
    activity_type = models.CharField(
        max_length=24,
        choices=ActivityType.choices,
        default=ActivityType.NOTE,
        db_index=True,
    )
    title = models.CharField(max_length=150)
    description = models.TextField(blank=True)
    performed_on = models.DateField(db_index=True)
    quantity = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        validators=(MinValueValidator(Decimal("0.01")),),
    )
    unit = models.CharField(max_length=32, blank=True)
    cost = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        validators=(MinValueValidator(Decimal("0.00")),),
    )
    attachment = models.FileField(
        upload_to=activity_attachment_upload_path,
        blank=True,
        null=True,
        validators=(validate_activity_attachment,),
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="farm_activities",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-performed_on", "-created_at")
        indexes = (
            models.Index(fields=("farm", "-performed_on")),
            models.Index(fields=("crop", "-performed_on")),
            models.Index(fields=("farm", "activity_type")),
        )

    def __str__(self):
        return f"{self.title} · {self.farm.name}"
