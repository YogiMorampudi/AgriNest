from django.contrib import admin

from .models import Farm, FarmActivity, FarmMembership


class FarmMembershipInline(admin.TabularInline):
    model = FarmMembership
    extra = 0


@admin.register(Farm)
class FarmAdmin(admin.ModelAdmin):
    list_display = ("name", "owner", "location", "land_area_acres", "water_source", "created_at")
    search_fields = ("name", "owner__email", "location", "water_source")
    inlines = (FarmMembershipInline,)


@admin.register(FarmMembership)
class FarmMembershipAdmin(admin.ModelAdmin):
    list_display = ("farm", "user", "role", "created_at")
    list_filter = ("role",)
    search_fields = ("farm__name", "user__email")


@admin.register(FarmActivity)
class FarmActivityAdmin(admin.ModelAdmin):
    list_display = ("title", "farm", "crop", "activity_type", "performed_on", "cost")
    list_filter = ("activity_type",)
    search_fields = ("title", "description", "farm__name", "crop__name")
