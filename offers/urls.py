from django.urls import path
from .views import hospital_offers_api, offers_view

urlpatterns = [
    path('', offers_view, name='offers'),
    path('api/hospital/', hospital_offers_api, name='hospital-offers-api'),
]