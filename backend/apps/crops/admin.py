from django.contrib import admin

from .models import Crop, CropStageLog


class CropStageLogInline(admin.TabularInline):
    model = CropStageLog
    extra = 0


@admin.register(Crop)
class CropAdmin(admin.ModelAdmin):
    list_display = ("name", "category", "variety", "farm", "growth_stage", "status", "plant_count", "expected_harvest_on")
    list_filter = ("category", "status", "growth_stage")
    search_fields = ("name", "variety", "farm__name")
    inlines = (CropStageLogInline,)


@admin.register(CropStageLog)
class CropStageLogAdmin(admin.ModelAdmin):
    list_display = ("crop", "stage", "observed_on", "health_status", "plant_count")
    list_filter = ("stage", "health_status")
    search_fields = ("crop__name", "notes")
