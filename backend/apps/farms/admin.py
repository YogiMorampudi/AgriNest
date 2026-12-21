from django.contrib import admin

from .models import Farm, FarmMembership


class FarmMembershipInline(admin.TabularInline):
    model = FarmMembership
    extra = 0


@admin.register(Farm)
class FarmAdmin(admin.ModelAdmin):
    list_display = ("name", "owner", "location", "land_area_acres", "created_at")
    search_fields = ("name", "owner__email", "location")
    inlines = (FarmMembershipInline,)


@admin.register(FarmMembership)
class FarmMembershipAdmin(admin.ModelAdmin):
    list_display = ("farm", "user", "role", "created_at")
    list_filter = ("role",)
    search_fields = ("farm__name", "user__email")
