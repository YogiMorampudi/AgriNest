from rest_framework.routers import DefaultRouter

from .views import FarmActivityViewSet, FarmViewSet

router = DefaultRouter()
router.register("activities", FarmActivityViewSet, basename="farm-activity")
router.register("", FarmViewSet, basename="farm")

urlpatterns = router.urls
