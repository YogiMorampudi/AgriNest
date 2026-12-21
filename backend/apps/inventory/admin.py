from django.contrib import admin

from .models import InventoryItem, StockTransaction


class StockTransactionInline(admin.TabularInline):
    model = StockTransaction
    extra = 0


@admin.register(InventoryItem)
class InventoryItemAdmin(admin.ModelAdmin):
    list_display = ("name", "category", "farm", "quantity", "unit", "reorder_level", "expiry_date")
    list_filter = ("category",)
    search_fields = ("name", "sku", "supplier", "farm__name")
    inlines = (StockTransactionInline,)


@admin.register(StockTransaction)
class StockTransactionAdmin(admin.ModelAdmin):
    list_display = ("item", "transaction_type", "quantity", "performed_on", "recorded_by")
    list_filter = ("transaction_type",)
    search_fields = ("item__name", "supplier", "farm__name")
