from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import (
    AdminMarketplaceOverviewView,
    AdminReportActionView,
    AdminUserToggleView,
    ListingEnquiryViewSet,
    MarketplaceNotificationViewSet,
    MarketplacePaymentConfigView,
    ProduceListingViewSet,
    ProduceOrderViewSet,
    RazorpayWebhookView,
)

router = DefaultRouter()
router.register("listings", ProduceListingViewSet, basename="marketplace-listing")
router.register("orders", ProduceOrderViewSet, basename="marketplace-order")
router.register("enquiries", ListingEnquiryViewSet, basename="marketplace-enquiry")
router.register("notifications", MarketplaceNotificationViewSet, basename="marketplace-notification")

urlpatterns = [
    path("admin/overview/", AdminMarketplaceOverviewView.as_view(), name="marketplace-admin-overview"),
    path("admin/reports/<uuid:report_id>/", AdminReportActionView.as_view(), name="marketplace-admin-report"),
    path("admin/users/<int:user_id>/", AdminUserToggleView.as_view(), name="marketplace-admin-user"),
    path("payment-config/", MarketplacePaymentConfigView.as_view(), name="marketplace-payment-config"),
    path("payments/webhook/", RazorpayWebhookView.as_view(), name="marketplace-razorpay-webhook"),
    *router.urls,
]
