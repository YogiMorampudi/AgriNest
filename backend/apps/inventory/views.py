import csv
from datetime import timedelta
from decimal import Decimal
import io

from django.db import transaction
from django.db.models import (
    BooleanField,
    Case,
    Count,
    DecimalField,
    Exists,
    ExpressionWrapper,
    F,
    OuterRef,
    Q,
    Sum,
    Value,
    When,
)
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.models import AccountProfile
from apps.crops.models import Crop
from apps.farms.models import Farm, FarmActivity, FarmMembership
from .models import InventoryItem, StockTransaction
from .permissions import InventoryAccessPermission
from .serializers import InventoryItemSerializer, StockTransactionSerializer


def _safe_csv_cell(value):
    text = "" if value is None else str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{text}"
    return text


class InventoryItemViewSet(viewsets.ModelViewSet):
    serializer_class = InventoryItemSerializer
    queryset = InventoryItem.objects.none()
    permission_classes = (IsAuthenticated, InventoryAccessPermission)
    http_method_names = ["get", "post", "patch", "put", "delete", "head", "options"]
    filterset_fields = ("farm", "category")
    search_fields = ("name", "sku", "supplier", "storage_location", "farm__name", "notes")
    ordering_fields = ("name", "quantity", "expiry_date", "purchase_price", "created_at", "updated_at")
    ordering = ("name", "farm__name")

    def get_accessible_farms(self):
        if self.request.user.is_superuser or self._is_super_admin():
            return Farm.objects.all()
        return Farm.objects.filter(
            Q(owner=self.request.user) | Q(memberships__user=self.request.user)
        ).distinct()

    def _is_super_admin(self):
        return AccountProfile.objects.filter(
            user_id=self.request.user.pk,
            role=AccountProfile.Role.SUPER_ADMIN,
        ).exists()

    def _apply_alert_filters(self, queryset):
        low_stock = self.request.query_params.get("low_stock")
        if low_stock and low_stock.lower() == "true":
            queryset = queryset.filter(reorder_level__gt=0, quantity__lte=F("reorder_level"))

        expiry = self.request.query_params.get("expiry")
        if expiry:
            today = timezone.localdate()
            soon_cutoff = today + timedelta(days=30)
            if expiry == "expired":
                queryset = queryset.filter(expiry_date__lt=today)
            elif expiry == "soon":
                queryset = queryset.filter(expiry_date__gte=today, expiry_date__lte=soon_cutoff)
            elif expiry == "alert":
                queryset = queryset.filter(expiry_date__lte=soon_cutoff)
        return queryset

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return InventoryItem.objects.none()
        base_qs = InventoryItem.objects.select_related("farm").annotate(
            transaction_count=Count("transactions", distinct=True)
        )
        if self.request.user.is_superuser or self._is_super_admin():
            qs = base_qs.annotate(
                can_manage=Value(True, output_field=BooleanField()),
                can_delete=Value(True, output_field=BooleanField()),
            )
        else:
            admin_membership = FarmMembership.objects.filter(
                farm_id=OuterRef("farm_id"),
                user=self.request.user,
                role=FarmMembership.Role.FARM_ADMIN,
            )
            manager_membership = FarmMembership.objects.filter(
                farm_id=OuterRef("farm_id"),
                user=self.request.user,
                role__in=(FarmMembership.Role.FARM_ADMIN, FarmMembership.Role.FARM_MANAGER),
            )
            qs = base_qs.filter(farm__in=self.get_accessible_farms()).annotate(
                can_manage=Case(
                    When(farm__owner=self.request.user, then=Value(True)),
                    default=Exists(manager_membership),
                    output_field=BooleanField(),
                ),
                can_delete=Case(
                    When(farm__owner=self.request.user, then=Value(True)),
                    default=Exists(admin_membership),
                    output_field=BooleanField(),
                ),
            )
        return self._apply_alert_filters(qs)

    def get_serializer(self, *args, **kwargs):
        serializer = super().get_serializer(*args, **kwargs)
        if getattr(self, "swagger_fake_view", False):
            return serializer
        inst = getattr(serializer, "child", serializer)
        inst.fields["farm"].queryset = self.get_accessible_farms()
        return serializer

    def perform_create(self, serializer):
        farm = serializer.validated_data["farm"]
        self.check_object_permissions(self.request, farm)
        with transaction.atomic():
            item = serializer.save(created_by=self.request.user)
            if item.quantity > 0:
                StockTransaction.objects.create(
                    item=item,
                    farm=item.farm,
                    transaction_type=StockTransaction.TransactionType.PURCHASE,
                    quantity=item.quantity,
                    unit_price=item.purchase_price,
                    supplier=item.supplier,
                    performed_on=timezone.localdate(),
                    notes="Initial stock recorded on item creation.",
                    recorded_by=self.request.user,
                )
            FarmActivity.objects.create(
                farm=item.farm,
                activity_type=FarmActivity.ActivityType.NOTE,
                title=f"Added inventory: {item.name}",
                description=f"{item.get_category_display()} · {item.quantity} {item.unit}",
                performed_on=timezone.localdate(),
                cost=item.total_value if item.purchase_price is not None else None,
                created_by=self.request.user,
            )
            serializer.instance = self.get_queryset().get(pk=item.pk)

    def perform_update(self, serializer):
        farm = serializer.validated_data.get("farm", serializer.instance.farm)
        self.check_object_permissions(self.request, farm)
        item = serializer.save()
        serializer.instance = self.get_queryset().get(pk=item.pk)

    @action(detail=True, methods=["get", "post"], url_path="transactions")
    def transactions(self, request, pk=None):
        item = self.get_object()
        if request.method == "GET":
            txs = item.transactions.select_related(
                "item", "farm", "crop", "recorded_by", "recorded_by__account_profile"
            )
            return Response(StockTransactionSerializer(txs, many=True).data)

        serializer = StockTransactionSerializer(data=request.data)
        serializer.fields["crop"].queryset = Crop.objects.filter(farm=item.farm)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        tx_type = data["transaction_type"]
        qty = data["quantity"]

        with transaction.atomic():
            locked = InventoryItem.objects.select_for_update().get(pk=item.pk)
            if tx_type in (
                StockTransaction.TransactionType.USAGE,
                StockTransaction.TransactionType.WASTE,
            ):
                if qty > locked.quantity:
                    return Response(
                        {"quantity": [f"Insufficient stock. Available: {locked.quantity} {locked.unit}."]},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                locked.quantity = (locked.quantity - qty).quantize(Decimal("0.01"))
            else:
                locked.quantity = (locked.quantity + qty).quantize(Decimal("0.01"))

            update_fields = ["quantity", "updated_at"]
            if tx_type == StockTransaction.TransactionType.PURCHASE:
                if data.get("unit_price") is not None:
                    locked.purchase_price = data["unit_price"]
                    update_fields.append("purchase_price")
                if data.get("supplier"):
                    locked.supplier = data["supplier"]
                    update_fields.append("supplier")
            locked.save(update_fields=update_fields)

            tx = StockTransaction.objects.create(
                item=locked,
                farm=locked.farm,
                crop=data.get("crop"),
                transaction_type=tx_type,
                quantity=qty,
                unit_price=data.get("unit_price"),
                supplier=data.get("supplier", ""),
                performed_on=data["performed_on"],
                notes=data.get("notes", ""),
                recorded_by=request.user,
            )

            tx_cost = None
            if tx_type == StockTransaction.TransactionType.PURCHASE and tx.unit_price is not None:
                tx_cost = (tx.quantity * tx.unit_price).quantize(Decimal("0.01"))
            activity_type = FarmActivity.ActivityType.NOTE
            if tx_type == StockTransaction.TransactionType.USAGE:
                if locked.category == InventoryItem.Category.FERTILIZER:
                    activity_type = FarmActivity.ActivityType.FERTILIZATION
                elif locked.category in (
                    InventoryItem.Category.PESTICIDE,
                    InventoryItem.Category.HERBICIDE,
                ):
                    activity_type = FarmActivity.ActivityType.PEST_CONTROL
                elif locked.category == InventoryItem.Category.SEED:
                    activity_type = FarmActivity.ActivityType.PLANTING
            FarmActivity.objects.create(
                farm=locked.farm,
                crop=tx.crop,
                activity_type=activity_type,
                title=f"Stock {tx.transaction_type}: {locked.name}",
                description=f"{tx.quantity} {locked.unit} · Remaining: {locked.quantity} {locked.unit}",
                performed_on=tx.performed_on,
                quantity=tx.quantity,
                unit=locked.unit,
                cost=tx_cost,
                created_by=request.user,
            )

        tx = StockTransaction.objects.select_related(
            "item", "farm", "crop", "recorded_by", "recorded_by__account_profile"
        ).get(pk=tx.pk)
        return Response(StockTransactionSerializer(tx).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=["get"], url_path="report")
    def report(self, request):
        farms_qs = self.get_accessible_farms()
        items_qs = InventoryItem.objects.filter(farm__in=farms_qs).select_related("farm")
        farm_filter = request.query_params.get("farm")
        if farm_filter:
            items_qs = items_qs.filter(farm_id=farm_filter)

        today = timezone.localdate()
        soon_cutoff = today + timedelta(days=30)
        since_30d = today - timedelta(days=30)

        value_expr = ExpressionWrapper(
            F("quantity") * F("purchase_price"),
            output_field=DecimalField(max_digits=16, decimal_places=2),
        )
        totals = items_qs.aggregate(
            total_items=Count("id"),
            total_value=Sum(value_expr, filter=Q(purchase_price__isnull=False)),
        )
        low_stock_qs = items_qs.filter(reorder_level__gt=0, quantity__lte=F("reorder_level"))
        expired_qs = items_qs.filter(expiry_date__lt=today)
        expiring_soon_qs = items_qs.filter(expiry_date__gte=today, expiry_date__lte=soon_cutoff)

        category_labels = dict(InventoryItem.Category.choices)
        cat_rows = (
            items_qs.values("category")
            .annotate(
                count=Count("id"),
                value=Sum(value_expr, filter=Q(purchase_price__isnull=False)),
            )
            .order_by("-count")
        )
        by_category = [
            {
                "key": row["category"],
                "name": category_labels.get(row["category"], row["category"]),
                "count": row["count"],
                "value": str((row["value"] or Decimal("0.00")).quantize(Decimal("0.01"))),
            }
            for row in cat_rows
        ]

        tx_qs = StockTransaction.objects.filter(item__in=items_qs)
        spend_expr = ExpressionWrapper(
            F("quantity") * F("unit_price"),
            output_field=DecimalField(max_digits=16, decimal_places=2),
        )
        tx_30d = tx_qs.filter(performed_on__gte=since_30d).aggregate(
            purchase_spend=Sum(
                spend_expr,
                filter=Q(
                    transaction_type=StockTransaction.TransactionType.PURCHASE,
                    unit_price__isnull=False,
                ),
            ),
            usage_count=Count("id", filter=Q(transaction_type=StockTransaction.TransactionType.USAGE)),
        )

        return Response({
            "total_items": totals["total_items"] or 0,
            "total_value": str((totals["total_value"] or Decimal("0.00")).quantize(Decimal("0.01"))),
            "low_stock_count": low_stock_qs.count(),
            "expired_count": expired_qs.count(),
            "expiring_soon_count": expiring_soon_qs.count(),
            "purchase_spend_30d": str((tx_30d["purchase_spend"] or Decimal("0.00")).quantize(Decimal("0.01"))),
            "usage_count_30d": tx_30d["usage_count"] or 0,
            "by_category": by_category,
            "low_stock_items": [
                {
                    "id": str(i.id),
                    "name": i.name,
                    "farm_name": i.farm.name,
                    "quantity": str(i.quantity),
                    "reorder_level": str(i.reorder_level),
                    "unit": i.unit,
                }
                for i in low_stock_qs[:10]
            ],
            "expiring_items": [
                {
                    "id": str(i.id),
                    "name": i.name,
                    "farm_name": i.farm.name,
                    "expiry_date": i.expiry_date.isoformat(),
                    "expiry_status": i.expiry_status,
                }
                for i in items_qs.filter(expiry_date__lte=soon_cutoff).order_by("expiry_date")[:10]
            ],
            "recent_transactions": StockTransactionSerializer(
                tx_qs.select_related("item", "farm", "crop", "recorded_by", "recorded_by__account_profile")[:8],
                many=True,
            ).data,
        })

    @action(detail=False, methods=["get"], url_path="report/export")
    def export_csv(self, request):
        items = self.filter_queryset(self.get_queryset())
        buffer = io.StringIO()
        writer = csv.writer(buffer)
        writer.writerow([
            "Name", "Category", "SKU", "Farm", "Quantity", "Unit",
            "Reorder Level", "Low Stock", "Unit Price (INR)", "Total Value (INR)",
            "Supplier", "Expiry Date", "Expiry Status", "Storage Location",
        ])
        for item in items:
            writer.writerow([
                _safe_csv_cell(item.name),
                _safe_csv_cell(item.get_category_display()),
                _safe_csv_cell(item.sku),
                _safe_csv_cell(item.farm.name),
                _safe_csv_cell(item.quantity),
                _safe_csv_cell(item.unit),
                _safe_csv_cell(item.reorder_level),
                "Yes" if item.is_low_stock else "No",
                _safe_csv_cell(item.purchase_price),
                _safe_csv_cell(item.total_value),
                _safe_csv_cell(item.supplier),
                _safe_csv_cell(item.expiry_date),
                _safe_csv_cell(item.expiry_status),
                _safe_csv_cell(item.storage_location),
            ])
        response = HttpResponse(buffer.getvalue(), content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = 'attachment; filename="agrinest-inventory-report.csv"'
        response["X-Content-Type-Options"] = "nosniff"
        return response
