from django.contrib import admin

from .models import ProduceListing, ProduceOrder


@admin.register(ProduceListing)
class ProduceListingAdmin(admin.ModelAdmin):
    list_display = ("title", "category", "seller", "price_per_unit", "unit", "quantity_available", "location_name", "availability_status")
    list_filter = ("category", "availability_status", "is_organic")
    search_fields = ("title", "variety", "location_name", "district", "state", "seller__email")


@admin.register(ProduceOrder)
class ProduceOrderAdmin(admin.ModelAdmin):
    list_display = ("listing", "buyer", "seller", "quantity", "total_price", "status", "created_at")
    list_filter = ("status",)
    search_fields = ("listing__title", "buyer__email", "seller__email")
