from rest_framework.routers import DefaultRouter

from .views import ProduceListingViewSet, ProduceOrderViewSet

router = DefaultRouter()
router.register("listings", ProduceListingViewSet, basename="marketplace-listing")
router.register("orders", ProduceOrderViewSet, basename="marketplace-order")

urlpatterns = router.urls
