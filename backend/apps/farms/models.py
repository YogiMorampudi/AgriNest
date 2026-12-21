import uuid
from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models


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
    irrigation_type = models.CharField(max_length=80, blank=True)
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
