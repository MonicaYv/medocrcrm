from django.urls import path
from .views import (
    doctor_offers_data,
    hospital_offers_api,
    offers_view,
    pharmacy_location_api,
    pharmacy_offers_api,
)

urlpatterns = [
    path('', offers_view, name='offers'),
    path('api/hospital/', hospital_offers_api, name='hospital-offers-api'),
    path('api/pharmacy/', pharmacy_offers_api, name='pharmacy-offers-api'),
    path('api/pharmacy/location/', pharmacy_location_api, name='pharmacy-location-api'),
    path("doctor/data/", doctor_offers_data, name="doctor_offers_data"),
]