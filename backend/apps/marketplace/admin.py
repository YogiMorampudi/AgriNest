from django.contrib import admin

from .models import ListingEnquiry, ListingReport, ProduceListing, ProduceOrder, SavedListing


@admin.register(ProduceListing)
class ProduceListingAdmin(admin.ModelAdmin):
    list_display = ("title", "category", "seller", "price_per_unit", "unit", "quantity_available", "location_name", "postal_code", "availability_status")
    list_filter = ("category", "availability_status", "is_organic")
    search_fields = ("title", "variety", "location_name", "district", "state", "postal_code", "seller__email")


@admin.register(ProduceOrder)
class ProduceOrderAdmin(admin.ModelAdmin):
    list_display = ("listing", "buyer", "seller", "quantity", "total_price", "status", "created_at")
    list_filter = ("status",)
    search_fields = ("listing__title", "buyer__email", "seller__email")


@admin.register(SavedListing)
class SavedListingAdmin(admin.ModelAdmin):
    list_display = ("user", "listing", "created_at")


@admin.register(ListingEnquiry)
class ListingEnquiryAdmin(admin.ModelAdmin):
    list_display = ("listing", "sender", "recipient", "created_at", "replied_at")


@admin.register(ListingReport)
class ListingReportAdmin(admin.ModelAdmin):
    list_display = ("listing", "reporter", "reason", "status", "created_at")
    list_filter = ("status",)
