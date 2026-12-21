import uuid
from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from apps.farms.models import Farm


class Crop(models.Model):
    class Status(models.TextChoices):
        PLANNED = "planned", "Planned"
        ACTIVE = "active", "Active"
        HARVESTED = "harvested", "Harvested"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    farm = models.ForeignKey(Farm, on_delete=models.CASCADE, related_name="crops")
    name = models.CharField(max_length=120)
    variety = models.CharField(max_length=120, blank=True)
    area_acres = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=(MinValueValidator(Decimal("0.01")),),
    )
    planted_on = models.DateField(null=True, blank=True)
    expected_harvest_on = models.DateField(null=True, blank=True)
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.PLANNED,
    )
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("name", "farm__name")
        indexes = (models.Index(fields=("farm", "status")),)

    def __str__(self):
        return f"{self.name} · {self.farm.name}"
