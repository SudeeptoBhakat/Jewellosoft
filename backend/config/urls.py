#
# JewelloSoft Community Edition
# Copyright (c) 2026 Sudeepta Bhakat
# Licensed under the JewelloSoft Community License.
#
from django.contrib import admin
from django.urls import path, include, re_path
from django.conf import settings
from django.views.static import serve
from rest_framework_simplejwt.views import TokenObtainPairView
from apps.accounts.views import CustomTokenRefreshView

urlpatterns = [
    path('admin/', admin.site.urls),
    
    # App URLs
    path('api/auth/token/', TokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('api/auth/token/refresh/', CustomTokenRefreshView.as_view(), name='token_refresh'),
    path('api/accounts/', include('apps.accounts.urls')),
    path('api/customers/', include('apps.customers.urls')),
    path('api/inventory/', include('apps.inventory.urls')),
    path('api/orders/', include('apps.orders.urls')),
    path('api/payments/', include('apps.payments.urls')),
    path('api/rates/', include('apps.rates.urls')),
    path('api/billing/', include('apps.billing.urls')),
    path('api/old-purchases/', include('apps.old_purchases.urls')),
    path('api/dues/', include('apps.dues.urls')),
    path('api/marketing/', include('apps.marketing.urls')),
    path('api/', include('apps.core.urls')),
    # Serve uploaded media files (watermarks, etc.) in both dev and packaged desktop builds
    re_path(r'^media/(?P<path>.*)$', serve, {'document_root': settings.MEDIA_ROOT}),
]
