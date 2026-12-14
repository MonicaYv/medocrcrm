from django.urls import path
from .views import doctor_offers_data, hospital_offers_api, offers_view

urlpatterns = [
    path('', offers_view, name='offers'),
    path('api/hospital/', hospital_offers_api, name='hospital-offers-api'),
    path("doctor/data/", doctor_offers_data, name="doctor_offers_data"),
]