"""
URL configuration for config project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/5.2/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.conf import settings
from django.contrib import admin
from django.core.cache import cache
from django.db import connection
from django.http import JsonResponse
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework.permissions import AllowAny, IsAdminUser


def health(request):
    checks = {"database": "ok", "cache": "ok"}
    healthy = True
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
    except Exception:
        checks["database"] = "error"
        healthy = False
    try:
        cache.set("_health_ping", "1", timeout=5)
        if cache.get("_health_ping") != "1":
            checks["cache"] = "error"
            healthy = False
    except Exception:
        checks["cache"] = "error"
        healthy = False
    return JsonResponse(
        {"status": "ok" if healthy else "degraded", "service": "agrinest-api", "checks": checks},
        status=200 if healthy else 503,
    )


schema_permissions = (AllowAny,) if settings.DEBUG else (IsAdminUser,)

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/v1/auth/', include('apps.accounts.urls')),
    path('api/v1/farms/', include('apps.farms.urls')),
    path('api/v1/crops/', include('apps.crops.urls')),
    path('api/v1/inventory/', include('apps.inventory.urls')),
    path('api/v1/marketplace/', include('apps.marketplace.urls')),
    path('api/v1/health/', health),
    path('api/v1/schema/', SpectacularAPIView.as_view(permission_classes=schema_permissions), name='schema'),
    path('api/v1/docs/', SpectacularSwaggerView.as_view(url_name='schema', permission_classes=schema_permissions), name='swagger-ui'),
]
