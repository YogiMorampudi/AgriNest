import json
import math
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Count, Q, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import AccountProfile
from apps.crops.models import Crop
from apps.farms.models import Farm
from apps.farms.views import _private_file_response
from .models import (
    ListingEnquiry,
    ListingReport,
    MarketplaceNotification,
    OrderStatusHistory,
    ProduceListing,
    ProduceOrder,
    SavedListing,
)
from .payments import (
    PaymentGatewayError,
    amount_to_paise,
    calculate_payment_amounts,
    create_razorpay_order,
    fetch_razorpay_payment,
    get_advance_discount_percent,
    get_razorpay_config,
    verify_razorpay_signature,
    verify_webhook_signature,
)
from .permissions import IsOrderParticipant, IsSellerOrReadOnly, IsSuperAdmin
from .serializers import (
    ListingEnquirySerializer,
    ListingReportSerializer,
    MarketplaceNotificationSerializer,
    OrderStatusUpdateSerializer,
    PaymentFailedSerializer,
    ProduceListingSerializer,
    ProduceOrderSerializer,
    VerifyPaymentSerializer,
    _user_display_name,
)

User = get_user_model()


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1 - a)))


def _parse_float(value):
    if value in (None, ""):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


class ProduceListingViewSet(viewsets.ModelViewSet):
    serializer_class = ProduceListingSerializer
    queryset = ProduceListing.objects.none()
    parser_classes = (JSONParser, MultiPartParser, FormParser)
    http_method_names = ["get", "post", "patch", "put", "delete", "head", "options"]
    filterset_fields = ("category", "availability_status", "is_organic")
    search_fields = ("title", "variety", "description", "location_name", "district", "state", "country", "postal_code")
    ordering_fields = ("price_per_unit", "created_at", "quantity_available")
    ordering = ("-created_at",)

    def get_permissions(self):
        if self.action in ("partial_update", "update", "destroy"):
            return (IsAuthenticated(), IsSellerOrReadOnly())
        return (IsAuthenticated(),)

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        if self.request and self.request.user and self.request.user.is_authenticated:
            ctx["saved_ids"] = set(
                SavedListing.objects.filter(user=self.request.user).values_list("listing_id", flat=True)
            )
        return ctx

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return ProduceListing.objects.none()
        if not self.request.user or not self.request.user.is_authenticated:
            return ProduceListing.objects.none()
        qs = ProduceListing.objects.select_related("seller", "seller__account_profile", "farm", "crop")
        if self.action == "mine":
            return qs.filter(seller=self.request.user)
        if self.action == "saved_list":
            return qs.filter(saved_by__user=self.request.user).exclude(seller=self.request.user)
        if self.action in ("partial_update", "update", "destroy"):
            return qs if self.request.user.is_superuser else qs.filter(seller=self.request.user)
        if self.action in ("retrieve", "photo", "contact", "toggle_save", "report"):
            if self.request.user.is_superuser:
                return qs
            return qs.filter(
                Q(
                    availability_status__in=(
                        ProduceListing.AvailabilityStatus.AVAILABLE,
                        ProduceListing.AvailabilityStatus.LOW_STOCK,
                    )
                )
                | Q(seller=self.request.user)
                | Q(orders__buyer=self.request.user)
                | Q(saved_by__user=self.request.user)
            ).distinct()

        if self.action == "list":
            # Marketplace discovery only shows other sellers' active listings;
            # sellers manage their own listings via /listings/mine/ in Dashboard.
            qs = qs.exclude(seller=self.request.user)
            availability = self.request.query_params.get("availability", "")
            if availability in (
                ProduceListing.AvailabilityStatus.AVAILABLE,
                ProduceListing.AvailabilityStatus.LOW_STOCK,
            ):
                qs = qs.filter(availability_status=availability)
            else:
                qs = qs.filter(
                    availability_status__in=(
                        ProduceListing.AvailabilityStatus.AVAILABLE,
                        ProduceListing.AvailabilityStatus.LOW_STOCK,
                    )
                )
            location = (self.request.query_params.get("location") or "").strip()
            lat = _parse_float(self.request.query_params.get("lat"))
            lng = _parse_float(self.request.query_params.get("lng"))
            has_coords = lat is not None and lng is not None and -90 <= lat <= 90 and -180 <= lng <= 180
            if location and not has_coords:
                tokens = [t.strip() for t in location.replace(",", " ").split() if t.strip()]
                for token in tokens[:6]:
                    qs = qs.filter(
                        Q(location_name__icontains=token)
                        | Q(district__icontains=token)
                        | Q(state__icontains=token)
                        | Q(country__icontains=token)
                        | Q(postal_code__icontains=token)
                    )
            min_price = _parse_float(self.request.query_params.get("min_price"))
            max_price = _parse_float(self.request.query_params.get("max_price"))
            if min_price is not None and min_price >= 0:
                qs = qs.filter(price_per_unit__gte=Decimal(str(min_price)))
            if max_price is not None and max_price >= 0:
                qs = qs.filter(price_per_unit__lte=Decimal(str(max_price)))
            organic = (self.request.query_params.get("organic") or "").lower()
            if organic == "true":
                qs = qs.filter(is_organic=True)
        return qs

    def get_serializer(self, *args, **kwargs):
        serializer = super().get_serializer(*args, **kwargs)
        if getattr(self, "swagger_fake_view", False):
            return serializer
        inst = getattr(serializer, "child", serializer)
        if self.request.user and self.request.user.is_authenticated:
            accessible_farms = (
                Farm.objects.all()
                if self.request.user.is_superuser
                else Farm.objects.filter(Q(owner=self.request.user) | Q(memberships__user=self.request.user)).distinct()
            )
            inst.fields["farm"].queryset = accessible_farms
            inst.fields["crop"].queryset = Crop.objects.filter(farm__in=accessible_farms)
        return serializer

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        lat = _parse_float(request.query_params.get("lat"))
        lng = _parse_float(request.query_params.get("lng"))
        radius_km = _parse_float(request.query_params.get("radius_km"))
        ordering = request.query_params.get("ordering", "")

        if lat is not None and lng is not None and -90 <= lat <= 90 and -180 <= lng <= 180:
            location = (request.query_params.get("location") or "").strip()
            tokens = [t.strip().lower() for t in location.replace(",", " ").split() if t.strip()][:6]

            def _matches_location(item):
                if not tokens:
                    return False
                haystack = " ".join(
                    part.lower()
                    for part in (
                        item.location_name or "",
                        item.district or "",
                        item.state or "",
                        item.country or "",
                        item.postal_code or "",
                    )
                    if part
                )
                return all(token in haystack for token in tokens)

            items = list(queryset)
            filtered = []
            for item in items:
                text_match = _matches_location(item)
                if item.latitude is not None and item.longitude is not None:
                    dist = _haversine_km(lat, lng, item.latitude, item.longitude)
                    item._distance_km = dist
                    within_radius = radius_km is None or radius_km <= 0 or dist <= radius_km
                    if not within_radius and not text_match:
                        continue
                else:
                    item._distance_km = None
                    if not text_match and radius_km is not None and radius_km > 0:
                        continue
                filtered.append(item)
            if ordering == "distance" or not ordering:
                filtered.sort(
                    key=lambda x: (x._distance_km is None, x._distance_km if x._distance_km is not None else float("inf"))
                )
            elif ordering == "price_per_unit":
                filtered.sort(key=lambda x: x.price_per_unit)
            elif ordering == "-price_per_unit":
                filtered.sort(key=lambda x: x.price_per_unit, reverse=True)
            elif ordering == "-created_at":
                filtered.sort(key=lambda x: x.created_at, reverse=True)

            page = self.paginate_queryset(filtered)
            if page is not None:
                serializer = self.get_serializer(page, many=True)
                return self.get_paginated_response(serializer.data)
            serializer = self.get_serializer(filtered, many=True)
            return Response(serializer.data)

        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            return self.get_paginated_response(serializer.data)
        serializer = self.get_serializer(queryset, many=True)
        return Response(serializer.data)

    def perform_create(self, serializer):
        qty = serializer.validated_data.get("quantity_available", Decimal("0.00"))
        min_qty = serializer.validated_data.get("min_order_quantity", Decimal("1.00"))
        status_val = serializer.validated_data.get("availability_status", ProduceListing.AvailabilityStatus.AVAILABLE)
        if qty <= 0:
            status_val = ProduceListing.AvailabilityStatus.SOLD_OUT
        elif status_val == ProduceListing.AvailabilityStatus.AVAILABLE and qty <= min_qty:
            status_val = ProduceListing.AvailabilityStatus.LOW_STOCK
        country_val = (serializer.validated_data.get("country") or "").strip()
        if not country_val:
            profile = getattr(self.request.user, "account_profile", None)
            country_val = (getattr(profile, "country", "") or "").strip()
        serializer.save(seller=self.request.user, availability_status=status_val, country=country_val)

    @action(detail=False, methods=["get"], url_path="mine")
    def mine(self, request):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            return self.get_paginated_response(serializer.data)
        serializer = self.get_serializer(queryset, many=True)
        return Response(serializer.data)

    @action(detail=True, methods=["get"], url_path="photo")
    def photo(self, request, pk=None):
        listing = self.get_object()
        response = _private_file_response(listing.photo, inline=True)
        response["Cache-Control"] = "private, no-store"
        return response

    @action(detail=True, methods=["get"], url_path="contact")
    def contact(self, request, pk=None):
        listing = self.get_object()
        profile = getattr(listing.seller, "account_profile", None)
        return Response({
            "seller_name": _user_display_name(listing.seller),
            "email": listing.seller.email,
            "mobile_number": profile.mobile_number if profile else "",
            "location_name": listing.location_name,
            "district": listing.district,
            "state": listing.state,
            "postal_code": listing.postal_code,
        })

    @action(detail=False, methods=["get"], url_path="saved")
    def saved_list(self, request):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        if page is not None:
            return self.get_paginated_response(self.get_serializer(page, many=True).data)
        return Response(self.get_serializer(queryset, many=True).data)

    @action(detail=True, methods=["post"], url_path="save")
    def toggle_save(self, request, pk=None):
        listing = self.get_object()
        existing = SavedListing.objects.filter(user=request.user, listing=listing).first()
        if existing:
            existing.delete()
            return Response({"saved": False})
        SavedListing.objects.create(user=request.user, listing=listing)
        return Response({"saved": True}, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="report")
    def report(self, request, pk=None):
        listing = self.get_object()
        serializer = ListingReportSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        report = serializer.save(listing=listing, reporter=request.user)
        return Response(ListingReportSerializer(report).data, status=status.HTTP_201_CREATED)


class ProduceOrderViewSet(viewsets.ModelViewSet):
    serializer_class = ProduceOrderSerializer
    queryset = ProduceOrder.objects.none()
    permission_classes = (IsAuthenticated, IsOrderParticipant)
    http_method_names = ["get", "post", "patch", "head", "options"]
    filterset_fields = ("status",)

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return ProduceOrder.objects.none()
        qs = ProduceOrder.objects.select_related(
            "listing",
            "buyer",
            "buyer__account_profile",
            "seller",
            "seller__account_profile",
        ).prefetch_related(
            "status_history",
            "status_history__changed_by",
            "status_history__changed_by__account_profile",
        )
        if self.request.user.is_superuser:
            base = qs
        else:
            base = qs.filter(Q(buyer=self.request.user) | Q(seller=self.request.user))
        role = self.request.query_params.get("role")
        if role == "buyer":
            return base.filter(buyer=self.request.user)
        if role == "seller":
            return base.filter(seller=self.request.user)
        return base

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        listing_obj = serializer.validated_data["listing"]
        qty = serializer.validated_data["quantity"]

        with transaction.atomic():
            listing = ProduceListing.objects.select_for_update().get(pk=listing_obj.pk)
            if listing.seller_id == request.user.pk:
                return Response(
                    {"detail": "You cannot place an order on your own listing."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if listing.availability_status not in (
                ProduceListing.AvailabilityStatus.AVAILABLE,
                ProduceListing.AvailabilityStatus.LOW_STOCK,
            ):
                return Response(
                    {"detail": "This listing is not currently available for ordering."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if qty < listing.min_order_quantity:
                return Response(
                    {"quantity": [f"Minimum order is {listing.min_order_quantity} {listing.unit}."]},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if qty > listing.quantity_available:
                return Response(
                    {"quantity": [f"Only {listing.quantity_available} {listing.unit} available."]},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            # Placing an order creates a PENDING request only.
            # Inventory is NOT deducted until the seller explicitly approves the order.
            unit_price = listing.price_per_unit
            total_price = (qty * unit_price).quantize(Decimal("0.01"))
            payment_method = serializer.validated_data.get(
                "payment_method",
                ProduceOrder.PaymentMethod.ONLINE_UPI,
            )
            discount_amount, final_payable = calculate_payment_amounts(total_price, payment_method)
            order = ProduceOrder.objects.create(
                listing=listing,
                buyer=request.user,
                seller=listing.seller,
                quantity=qty,
                unit_price=unit_price,
                total_price=total_price,
                discount_amount=discount_amount,
                final_payable_amount=final_payable,
                payment_method=payment_method,
                payment_status=ProduceOrder.PaymentStatus.PENDING,
                status=ProduceOrder.Status.PENDING,
                inventory_deducted=False,
                delivery_location=serializer.validated_data.get("delivery_location", ""),
                contact_phone=serializer.validated_data.get("contact_phone", ""),
                notes=serializer.validated_data.get("notes", ""),
            )
            OrderStatusHistory.objects.create(
                order=order,
                from_status="",
                to_status=ProduceOrder.Status.PENDING,
                changed_by=request.user,
                note="Order request placed — awaiting seller approval.",
            )
            buyer_name = _user_display_name(request.user)
            MarketplaceNotification.objects.create(
                recipient=listing.seller,
                order=order,
                notification_type=MarketplaceNotification.Type.ORDER_REQUEST,
                title="New order request",
                message=(
                    f"{buyer_name} requested {qty} {listing.unit} of {listing.title} "
                    f"(₹{total_price}). Approve or reject in Dashboard → Marketplace."
                ),
            )
        order = self.get_queryset().get(pk=order.pk)
        return Response(self.get_serializer(order).data, status=status.HTTP_201_CREATED)

    def partial_update(self, request, *args, **kwargs):
        order = self.get_object()
        serializer = OrderStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        new_status = serializer.validated_data["status"]
        rejection_reason = (serializer.validated_data.get("rejection_reason") or "").strip()
        note = (serializer.validated_data.get("note") or "").strip()
        status_labels = dict(ProduceOrder.Status.choices)

        with transaction.atomic():
            locked_order = ProduceOrder.objects.select_for_update().select_related("listing", "buyer", "seller").get(pk=order.pk)
            old_status = locked_order.status
            is_seller = locked_order.seller_id == request.user.pk or request.user.is_superuser
            is_buyer = locked_order.buyer_id == request.user.pk

            if new_status == ProduceOrder.Status.ACCEPTED and old_status == ProduceOrder.Status.ACCEPTED:
                return Response(
                    {"detail": "This order has already been accepted."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if new_status == old_status:
                return Response(
                    {"detail": f"Order is already {status_labels.get(old_status, old_status)}."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if old_status in (
                ProduceOrder.Status.REJECTED,
                ProduceOrder.Status.DELIVERED,
                ProduceOrder.Status.CANCELLED,
            ):
                return Response(
                    {"detail": f"Cannot change status of a {status_labels.get(old_status, old_status).lower()} order."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if new_status == ProduceOrder.Status.CANCELLED:
                if is_seller:
                    if old_status == ProduceOrder.Status.PENDING:
                        return Response(
                            {"detail": "Reject pending order requests with a rejection reason instead of cancelling."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                elif not (is_buyer and old_status == ProduceOrder.Status.PENDING):
                    return Response(
                        {"detail": "You can only cancel a pending order request."},
                        status=status.HTTP_403_FORBIDDEN,
                    )
            elif not is_seller:
                return Response(
                    {"detail": "Only the seller can approve, reject, or update order delivery status."},
                    status=status.HTTP_403_FORBIDDEN,
                )

            allowed_next = ProduceOrder.ALLOWED_TRANSITIONS.get(old_status, set())
            if new_status not in allowed_next:
                return Response(
                    {
                        "detail": (
                            f"Cannot change order status from {status_labels.get(old_status, old_status)} "
                            f"to {status_labels.get(new_status, new_status)}."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if new_status == ProduceOrder.Status.REJECTED and not rejection_reason:
                return Response(
                    {"rejection_reason": ["Rejection reason is required when rejecting an order."]},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            update_fields = ["status", "updated_at"]
            if new_status == ProduceOrder.Status.ACCEPTED:
                listing = ProduceListing.objects.select_for_update().get(pk=locked_order.listing_id)
                if not locked_order.inventory_deducted:
                    if locked_order.quantity > listing.quantity_available:
                        return Response(
                            {
                                "detail": (
                                    f"Insufficient stock to approve this order. "
                                    f"Only {listing.quantity_available} {listing.unit} available."
                                )
                            },
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                    listing.quantity_available = (listing.quantity_available - locked_order.quantity).quantize(
                        Decimal("0.01")
                    )
                    if listing.quantity_available <= 0:
                        listing.availability_status = ProduceListing.AvailabilityStatus.SOLD_OUT
                    elif listing.quantity_available <= listing.min_order_quantity:
                        listing.availability_status = ProduceListing.AvailabilityStatus.LOW_STOCK
                    listing.save(update_fields=("quantity_available", "availability_status", "updated_at"))
                    locked_order.inventory_deducted = True
                    update_fields.append("inventory_deducted")

            elif new_status in (ProduceOrder.Status.REJECTED, ProduceOrder.Status.CANCELLED) and locked_order.inventory_deducted:
                listing = ProduceListing.objects.select_for_update().get(pk=locked_order.listing_id)
                listing.quantity_available = (listing.quantity_available + locked_order.quantity).quantize(
                    Decimal("0.01")
                )
                if listing.availability_status == ProduceListing.AvailabilityStatus.SOLD_OUT:
                    listing.availability_status = ProduceListing.AvailabilityStatus.AVAILABLE
                elif (
                    listing.availability_status == ProduceListing.AvailabilityStatus.LOW_STOCK
                    and listing.quantity_available > listing.min_order_quantity
                ):
                    listing.availability_status = ProduceListing.AvailabilityStatus.AVAILABLE
                listing.save(update_fields=("quantity_available", "availability_status", "updated_at"))
                locked_order.inventory_deducted = False
                update_fields.append("inventory_deducted")

            now = timezone.now()
            ts_field = ProduceOrder.STATUS_TIMESTAMP_FIELDS.get(new_status)
            if ts_field:
                setattr(locked_order, ts_field, now)
                update_fields.append(ts_field)

            locked_order.status = new_status
            if new_status == ProduceOrder.Status.REJECTED:
                locked_order.rejection_reason = rejection_reason
                update_fields.append("rejection_reason")
            if note:
                locked_order.status_note = note
                update_fields.append("status_note")
            locked_order.save(update_fields=update_fields)

            history_note = rejection_reason if new_status == ProduceOrder.Status.REJECTED else note
            OrderStatusHistory.objects.create(
                order=locked_order,
                from_status=old_status,
                to_status=new_status,
                changed_by=request.user,
                note=history_note,
            )

            listing_title = locked_order.listing.title
            unit = locked_order.listing.unit
            new_label = status_labels.get(new_status, new_status)
            if new_status == ProduceOrder.Status.CANCELLED and is_buyer and not is_seller:
                buyer_name = _user_display_name(request.user)
                MarketplaceNotification.objects.create(
                    recipient=locked_order.seller,
                    order=locked_order,
                    notification_type=MarketplaceNotification.Type.ORDER_STATUS,
                    title="Order request cancelled",
                    message=f"{buyer_name} cancelled their pending order for {listing_title}.",
                )
            else:
                if new_status == ProduceOrder.Status.ACCEPTED:
                    title = "Order accepted"
                    msg = (
                        f"Seller accepted your order for {locked_order.quantity} {unit} of "
                        f"{listing_title} (₹{locked_order.total_price})."
                    )
                elif new_status == ProduceOrder.Status.REJECTED:
                    title = "Order rejected"
                    msg = (
                        f"Seller rejected your order for {listing_title}. "
                        f"Reason: {rejection_reason}"
                    )
                else:
                    title = f"Order {new_label}"
                    msg = f"Your order for {listing_title} is now {new_label}."
                    if note:
                        msg = f"{msg} Note: {note}"
                MarketplaceNotification.objects.create(
                    recipient=locked_order.buyer,
                    order=locked_order,
                    notification_type=MarketplaceNotification.Type.ORDER_STATUS,
                    title=title,
                    message=msg,
                )

        order = self.get_queryset().get(pk=order.pk)
        return Response(self.get_serializer(order).data)

    @action(detail=True, methods=["post"], url_path="create-payment")
    def create_payment(self, request, pk=None):
        order = self.get_object()
        with transaction.atomic():
            locked = ProduceOrder.objects.select_for_update().select_related("listing", "buyer", "buyer__account_profile").get(pk=order.pk)
            if locked.buyer_id != request.user.pk:
                return Response({"detail": "Only the buyer can initiate payment for this order."}, status=status.HTTP_403_FORBIDDEN)
            if locked.payment_method == ProduceOrder.PaymentMethod.PAY_AT_PICKUP:
                return Response({"detail": "This order is marked as Pay at Pickup."}, status=status.HTTP_400_BAD_REQUEST)
            if locked.payment_status == ProduceOrder.PaymentStatus.PAID:
                return Response({"detail": "This order has already been paid."}, status=status.HTTP_400_BAD_REQUEST)
            if locked.status in (ProduceOrder.Status.REJECTED, ProduceOrder.Status.CANCELLED):
                return Response({"detail": "Cannot pay for a rejected or cancelled order."}, status=status.HTTP_400_BAD_REQUEST)

            discount_amount, final_payable = calculate_payment_amounts(locked.total_price, locked.payment_method)
            if locked.final_payable_amount != final_payable or locked.discount_amount != discount_amount:
                locked.discount_amount = discount_amount
                locked.final_payable_amount = final_payable
                locked.save(update_fields=("discount_amount", "final_payable_amount", "updated_at"))

            key_id, key_secret, _ = get_razorpay_config()
            if not key_id or not key_secret:
                return Response(
                    {
                        "detail": (
                            "Razorpay payment gateway is not configured yet. "
                            "Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET on the server."
                        )
                    },
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )

            razorpay_order_id = locked.razorpay_order_id
            if not razorpay_order_id:
                try:
                    rz_order = create_razorpay_order(
                        amount_inr=final_payable,
                        receipt=f"an_{str(locked.id).replace('-', '')[:24]}",
                        notes={
                            "agrinest_order_id": str(locked.id),
                            "listing_title": locked.listing.title[:80],
                        },
                    )
                except PaymentGatewayError as exc:
                    return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
                razorpay_order_id = str(rz_order.get("id") or "")
                if not razorpay_order_id:
                    return Response({"detail": "Payment gateway returned an invalid order."}, status=status.HTTP_502_BAD_GATEWAY)
                locked.razorpay_order_id = razorpay_order_id
                locked.payment_failure_reason = ""
                locked.save(update_fields=("razorpay_order_id", "payment_failure_reason", "updated_at"))

        return Response({
            "key_id": key_id,
            "razorpay_order_id": razorpay_order_id,
            "amount_paise": amount_to_paise(final_payable),
            "currency": "INR",
            "amount": str(locked.total_price),
            "discount_percent": str(get_advance_discount_percent()),
            "discount_amount": str(discount_amount),
            "final_payable_amount": str(final_payable),
            "order_id": str(locked.id),
            "listing_title": locked.listing.title,
            "buyer_name": _user_display_name(locked.buyer),
            "buyer_email": locked.buyer.email,
            "contact_phone": locked.contact_phone or getattr(getattr(locked.buyer, "account_profile", None), "mobile_number", ""),
        })

    @action(detail=True, methods=["post"], url_path="verify-payment")
    def verify_payment(self, request, pk=None):
        order = self.get_object()
        serializer = VerifyPaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        rz_order_id = serializer.validated_data["razorpay_order_id"].strip()
        rz_payment_id = serializer.validated_data["razorpay_payment_id"].strip()
        rz_signature = serializer.validated_data["razorpay_signature"].strip()

        with transaction.atomic():
            locked = ProduceOrder.objects.select_for_update().select_related("listing", "buyer", "seller").get(pk=order.pk)
            if locked.buyer_id != request.user.pk:
                return Response({"detail": "Only the buyer can verify payment for this order."}, status=status.HTTP_403_FORBIDDEN)
            if locked.payment_status == ProduceOrder.PaymentStatus.PAID:
                return Response({"detail": "This order has already been paid."}, status=status.HTTP_400_BAD_REQUEST)
            if not locked.razorpay_order_id or rz_order_id != locked.razorpay_order_id:
                return Response({"detail": "Payment order ID mismatch."}, status=status.HTTP_400_BAD_REQUEST)
            if not verify_razorpay_signature(rz_order_id, rz_payment_id, rz_signature):
                locked.payment_status = ProduceOrder.PaymentStatus.FAILED
                locked.payment_failure_reason = "Payment signature verification failed."
                locked.save(update_fields=("payment_status", "payment_failure_reason", "updated_at"))
                return Response({"detail": "Payment signature verification failed."}, status=status.HTTP_400_BAD_REQUEST)

            try:
                payment_data = fetch_razorpay_payment(rz_payment_id)
            except PaymentGatewayError as exc:
                return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)

            expected_paise = amount_to_paise(locked.final_payable_amount or locked.total_price)
            if (
                payment_data.get("order_id") != locked.razorpay_order_id
                or payment_data.get("currency") != "INR"
                or int(payment_data.get("amount") or 0) != expected_paise
                or payment_data.get("status") not in ("captured", "authorized")
            ):
                locked.payment_status = ProduceOrder.PaymentStatus.FAILED
                locked.payment_failure_reason = "Razorpay payment verification failed."
                locked.save(update_fields=("payment_status", "payment_failure_reason", "updated_at"))
                return Response({"detail": "Payment could not be verified with Razorpay."}, status=status.HTTP_400_BAD_REQUEST)

            locked.payment_status = ProduceOrder.PaymentStatus.PAID
            locked.razorpay_payment_id = rz_payment_id
            locked.razorpay_signature = rz_signature
            locked.payment_failure_reason = ""
            locked.paid_at = timezone.now()
            locked.save(
                update_fields=(
                    "payment_status",
                    "razorpay_payment_id",
                    "razorpay_signature",
                    "payment_failure_reason",
                    "paid_at",
                    "updated_at",
                )
            )
            OrderStatusHistory.objects.create(
                order=locked,
                from_status=locked.status,
                to_status=locked.status,
                changed_by=request.user,
                note=f"Online/UPI payment verified ({rz_payment_id}) — ₹{locked.final_payable_amount}.",
            )
            MarketplaceNotification.objects.create(
                recipient=locked.seller,
                order=locked,
                notification_type=MarketplaceNotification.Type.ORDER_STATUS,
                title="Payment received",
                message=f"Buyer paid ₹{locked.final_payable_amount} via Online/UPI for {locked.listing.title}.",
            )
            MarketplaceNotification.objects.create(
                recipient=locked.buyer,
                order=locked,
                notification_type=MarketplaceNotification.Type.ORDER_STATUS,
                title="Payment successful",
                message=f"Your payment of ₹{locked.final_payable_amount} for {locked.listing.title} is verified and marked Paid.",
            )

        order = self.get_queryset().get(pk=order.pk)
        return Response(self.get_serializer(order).data)

    @action(detail=True, methods=["post"], url_path="payment-failed")
    def payment_failed(self, request, pk=None):
        order = self.get_object()
        serializer = PaymentFailedSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reason = (serializer.validated_data.get("reason") or "Payment failed.").strip()[:300]
        with transaction.atomic():
            locked = ProduceOrder.objects.select_for_update().get(pk=order.pk)
            if locked.buyer_id != request.user.pk:
                return Response({"detail": "Only the buyer can update payment status for this order."}, status=status.HTTP_403_FORBIDDEN)
            if locked.payment_status == ProduceOrder.PaymentStatus.PAID:
                return Response({"detail": "This order is already paid."}, status=status.HTTP_400_BAD_REQUEST)
            locked.payment_status = ProduceOrder.PaymentStatus.FAILED
            locked.payment_failure_reason = reason
            locked.save(update_fields=("payment_status", "payment_failure_reason", "updated_at"))
        order = self.get_queryset().get(pk=order.pk)
        return Response(self.get_serializer(order).data)

    @action(detail=True, methods=["post"], url_path="confirm-pickup-payment")
    def confirm_pickup_payment(self, request, pk=None):
        order = self.get_object()
        with transaction.atomic():
            locked = ProduceOrder.objects.select_for_update().select_related("listing", "buyer").get(pk=order.pk)
            if locked.seller_id != request.user.pk and not request.user.is_superuser:
                return Response({"detail": "Only the seller can confirm Pay at Pickup payment receipt."}, status=status.HTTP_403_FORBIDDEN)
            if locked.payment_method != ProduceOrder.PaymentMethod.PAY_AT_PICKUP:
                return Response({"detail": "This action is only for Pay at Pickup orders."}, status=status.HTTP_400_BAD_REQUEST)
            if locked.status in (
                ProduceOrder.Status.PENDING,
                ProduceOrder.Status.REJECTED,
                ProduceOrder.Status.CANCELLED,
            ):
                return Response({"detail": "Accept the order before confirming pickup payment."}, status=status.HTTP_400_BAD_REQUEST)
            if locked.payment_status == ProduceOrder.PaymentStatus.PAID:
                return Response({"detail": "Payment for this order is already confirmed as Paid."}, status=status.HTTP_400_BAD_REQUEST)

            locked.payment_status = ProduceOrder.PaymentStatus.PAID
            locked.paid_at = timezone.now()
            locked.payment_confirmed_by = request.user
            locked.payment_failure_reason = ""
            locked.save(update_fields=("payment_status", "paid_at", "payment_confirmed_by", "payment_failure_reason", "updated_at"))
            OrderStatusHistory.objects.create(
                order=locked,
                from_status=locked.status,
                to_status=locked.status,
                changed_by=request.user,
                note=f"Pay at Pickup payment confirmed received (₹{locked.final_payable_amount or locked.total_price}).",
            )
            MarketplaceNotification.objects.create(
                recipient=locked.buyer,
                order=locked,
                notification_type=MarketplaceNotification.Type.ORDER_STATUS,
                title="Payment confirmed",
                message=f"Seller confirmed your Pay at Pickup payment of ₹{locked.final_payable_amount or locked.total_price} for {locked.listing.title}.",
            )

        order = self.get_queryset().get(pk=order.pk)
        return Response(self.get_serializer(order).data)


@method_decorator(csrf_exempt, name="dispatch")
class RazorpayWebhookView(APIView):
    permission_classes = (AllowAny,)
    authentication_classes = ()

    def post(self, request):
        _, _, webhook_secret = get_razorpay_config()
        if not webhook_secret:
            return Response({"detail": "Webhook secret not configured."}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        signature = request.META.get("HTTP_X_RAZORPAY_SIGNATURE", "")
        if not verify_webhook_signature(request.body, signature):
            return Response({"detail": "Invalid webhook signature."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            event_payload = json.loads(request.body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return Response({"detail": "Invalid JSON payload."}, status=status.HTTP_400_BAD_REQUEST)
        event_type = event_payload.get("event")
        entity = ((event_payload.get("payload") or {}).get("payment") or {}).get("entity") or {}
        rz_order_id = entity.get("order_id") or ""
        rz_payment_id = entity.get("id") or ""
        if not rz_order_id:
            return Response({"status": "ignored"})

        with transaction.atomic():
            order = ProduceOrder.objects.select_for_update().select_related("listing").filter(razorpay_order_id=rz_order_id).first()
            if not order:
                return Response({"status": "ignored"})
            expected_paise = amount_to_paise(order.final_payable_amount or order.total_price)
            if event_type == "payment.captured" and order.payment_status != ProduceOrder.PaymentStatus.PAID:
                if entity.get("currency") == "INR" and int(entity.get("amount") or 0) == expected_paise:
                    order.payment_status = ProduceOrder.PaymentStatus.PAID
                    order.razorpay_payment_id = rz_payment_id
                    order.payment_failure_reason = ""
                    order.paid_at = timezone.now()
                    order.save(update_fields=("payment_status", "razorpay_payment_id", "payment_failure_reason", "paid_at", "updated_at"))
                    MarketplaceNotification.objects.create(
                        recipient=order.buyer,
                        order=order,
                        notification_type=MarketplaceNotification.Type.ORDER_STATUS,
                        title="Payment successful",
                        message=f"Your payment of ₹{order.final_payable_amount or order.total_price} for {order.listing.title} is confirmed.",
                    )
            elif event_type == "payment.failed" and order.payment_status != ProduceOrder.PaymentStatus.PAID:
                order.payment_status = ProduceOrder.PaymentStatus.FAILED
                order.payment_failure_reason = str(entity.get("error_description") or "Payment failed.")[:300]
                order.save(update_fields=("payment_status", "payment_failure_reason", "updated_at"))
        return Response({"status": "ok"})


class MarketplaceNotificationViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = MarketplaceNotificationSerializer
    queryset = MarketplaceNotification.objects.none()
    permission_classes = (IsAuthenticated,)
    http_method_names = ["get", "post", "head", "options"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return MarketplaceNotification.objects.none()
        return MarketplaceNotification.objects.filter(recipient=self.request.user)

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        unread_count = queryset.filter(is_read=False).count()
        page = self.paginate_queryset(queryset)
        if page is not None:
            response = self.get_paginated_response(self.get_serializer(page, many=True).data)
            response.data["unread_count"] = unread_count
            return response
        return Response({
            "count": queryset.count(),
            "unread_count": unread_count,
            "results": self.get_serializer(queryset, many=True).data,
        })

    @action(detail=True, methods=["post"], url_path="read")
    def mark_read(self, request, pk=None):
        notification = self.get_object()
        if not notification.is_read:
            notification.is_read = True
            notification.save(update_fields=("is_read",))
        unread_count = self.get_queryset().filter(is_read=False).count()
        return Response({
            **self.get_serializer(notification).data,
            "unread_count": unread_count,
        })

    @action(detail=False, methods=["post"], url_path="read-all")
    def mark_all_read(self, request):
        self.get_queryset().filter(is_read=False).update(is_read=True)
        return Response({"unread_count": 0})


class ListingEnquiryViewSet(viewsets.ModelViewSet):
    serializer_class = ListingEnquirySerializer
    queryset = ListingEnquiry.objects.none()
    permission_classes = (IsAuthenticated,)
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return ListingEnquiry.objects.none()
        return ListingEnquiry.objects.filter(
            Q(sender=self.request.user) | Q(recipient=self.request.user)
        ).select_related("listing", "sender", "sender__account_profile", "recipient", "recipient__account_profile")

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        listing = serializer.validated_data["listing"]
        if (
            listing.availability_status == ProduceListing.AvailabilityStatus.PAUSED
            and listing.seller_id != request.user.pk
            and not request.user.is_superuser
        ):
            return Response(
                {"detail": "This listing is not currently accepting enquiries."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if listing.seller_id == request.user.pk:
            return Response(
                {"detail": "You cannot send an enquiry to your own listing."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        enquiry = serializer.save(sender=request.user, recipient=listing.seller)
        return Response(self.get_serializer(enquiry).data, status=status.HTTP_201_CREATED)

    def partial_update(self, request, *args, **kwargs):
        enquiry = self.get_object()
        if enquiry.recipient_id != request.user.pk and not request.user.is_superuser:
            return Response(
                {"detail": "Only the seller can reply to this enquiry."},
                status=status.HTTP_403_FORBIDDEN,
            )
        reply = (request.data.get("reply") or "").strip()
        if not reply:
            return Response({"reply": ["Reply message cannot be empty."]}, status=status.HTTP_400_BAD_REQUEST)
        enquiry.reply = reply[:1000]
        enquiry.replied_at = timezone.now()
        enquiry.save(update_fields=("reply", "replied_at"))
        return Response(self.get_serializer(enquiry).data)


class AdminMarketplaceOverviewView(APIView):
    permission_classes = (IsSuperAdmin,)

    def get(self, request):
        active_listings = ProduceListing.objects.filter(
            availability_status__in=(
                ProduceListing.AvailabilityStatus.AVAILABLE,
                ProduceListing.AvailabilityStatus.LOW_STOCK,
            )
        ).count()
        order_agg = ProduceOrder.objects.exclude(
            status__in=(ProduceOrder.Status.CANCELLED, ProduceOrder.Status.REJECTED)
        ).aggregate(
            total_orders=Count("id"),
            gmv=Sum("total_price"),
        )
        reports = ListingReport.objects.select_related(
            "listing", "reporter", "reporter__account_profile"
        ).order_by("-created_at")[:20]
        users = User.objects.select_related("account_profile").order_by("-date_joined")[:25]
        recent_orders = ProduceOrder.objects.select_related(
            "listing", "buyer", "buyer__account_profile", "seller", "seller__account_profile"
        ).order_by("-created_at")[:15]
        cat_labels = dict(ProduceListing.Category.choices)
        categories = [
            {"key": r["category"], "name": cat_labels.get(r["category"], r["category"]), "count": r["count"]}
            for r in ProduceListing.objects.values("category").annotate(count=Count("id")).order_by("-count")
        ]
        return Response({
            "stats": {
                "total_users": User.objects.count(),
                "total_listings": ProduceListing.objects.count(),
                "active_listings": active_listings,
                "total_orders": order_agg["total_orders"] or 0,
                "gross_order_volume": str((order_agg["gmv"] or Decimal("0.00")).quantize(Decimal("0.01"))),
                "open_reports": ListingReport.objects.filter(status=ListingReport.Status.OPEN).count(),
            },
            "categories": categories,
            "reports": ListingReportSerializer(reports, many=True).data,
            "users": [
                {
                    "id": u.pk,
                    "email": u.email,
                    "full_name": _user_display_name(u),
                    "role": getattr(getattr(u, "account_profile", None), "role", "farmer"),
                    "email_verified": getattr(getattr(u, "account_profile", None), "email_verified", False),
                    "is_active": u.is_active,
                    "date_joined": u.date_joined.strftime("%Y-%m-%d"),
                }
                for u in users
            ],
            "recent_orders": ProduceOrderSerializer(recent_orders, many=True, context={"request": request}).data,
        })


class AdminReportActionView(APIView):
    permission_classes = (IsSuperAdmin,)

    def patch(self, request, report_id):
        report = get_object_or_404(ListingReport.objects.select_related("listing"), pk=report_id)
        action_val = request.data.get("action")
        if action_val not in ("dismiss", "pause_listing"):
            return Response({"detail": "Action must be 'dismiss' or 'pause_listing'."}, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            if action_val == "pause_listing":
                report.listing.availability_status = ProduceListing.AvailabilityStatus.PAUSED
                report.listing.save(update_fields=("availability_status", "updated_at"))
                report.status = ListingReport.Status.ACTIONED
            else:
                report.status = ListingReport.Status.DISMISSED
            report.reviewed_by = request.user
            report.save(update_fields=("status", "reviewed_by", "updated_at"))
        return Response(ListingReportSerializer(report).data)


class AdminUserToggleView(APIView):
    permission_classes = (IsSuperAdmin,)

    def patch(self, request, user_id):
        target = get_object_or_404(User, pk=user_id)
        if target.pk == request.user.pk:
            return Response({"detail": "You cannot deactivate your own admin account."}, status=status.HTTP_400_BAD_REQUEST)
        if "is_active" in request.data:
            target.is_active = bool(request.data["is_active"])
            target.save(update_fields=("is_active",))
        return Response({"id": target.pk, "is_active": target.is_active})
