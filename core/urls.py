from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from registration import views
from dashboard import views as dashboard_views
from services.views import beds_facilities_view
urlpatterns = [    
    path('', views.new_signin, name='login'),
    path('beds_facilities/', beds_facilities_view, name="beds_facilities"),
    path('lab-verification/', views.lab_verification, name='lab_verification'),
    # path('pharmacy-verification/', views.pharmacy_verification, name='pharmacy_verification'),
    path('admin/', admin.site.urls),
    path('user/', include('registration.urls')),
    path('dashboard', dashboard_views.dashboard_home, name='dashboard'),
    path('logout/', dashboard_views.logout_view, name='logout'),
    path('map/', include('maps.urls')),
    path('help/', include('support.urls')),
    path('settings/', include('settings.urls')),
    path('support/', include('support.urls')),
    path('posts/', include('ngopost.urls')),
    path('donate/', include('donate.urls')),
    path('points/', include('points.urls')),    # ... other apps
    path('coupons/', include('coupon.urls')),
    path('dashboard/', include('dashboard.urls')),
    path('orders/', include('orders.urls')),
    path('shared/', include('shared.urls')),
    path('subscription/', include('subscription.urls')),
    path('reports/', include('reports.urls')),
    path('appointment/', include('appointments.urls')),
    path('services/', include('services.urls')),
    path('staff/', include('staff.urls')),
    path('history/', include('history.urls')),
    path('offers/', include('offers.urls')),
    path('payout/', include('payout.urls')),
    path('inventory/', include('inventory.urls')),
    path('consult/', include('consult.urls')),
# ]+ static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
]

# Serve uploaded documents via a custom view that guarantees correct headers:
# X-Frame-Options: SAMEORIGIN (needed for iframe previews) and Cache-Control: no-cache.
# This replaces the DEBUG-only static() helper for the /document/ URL prefix.
from django.urls import re_path
from settings import views as settings_views
urlpatterns += [
    path('team-permission/', settings_views.hospital_team_permission, name='hospital_team_permission'),
    path('doctor/team-permission/', settings_views.doctor_team_permission, name='doctor_team_permission'),
    re_path(r'^document/(?P<path>.+)$', settings_views.serve_document, name='serve_document'),
]

if settings.DEBUG:
    # ... existing code ...
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)

# urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)

from django.views.generic.base import RedirectView

urlpatterns += [
    path('offers/', RedirectView.as_view(url='/coupons/', permanent=False), name='offers_redirect'),
    path('inventory/', RedirectView.as_view(url='/services/', permanent=False), name='inventory_redirect'),
    path('payout/', RedirectView.as_view(url='/dashboard/advance/', permanent=False), name='payout_redirect'),
]
