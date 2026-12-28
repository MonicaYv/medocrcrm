from django.urls import path
from . import views
from .views import (
    doctor_earnings_data,
    doctor_earnings_export,
    doctor_earnings_receipt,
    doctor_payout_methods,
    hospital_earnings_data,
    hospital_earnings_export,
    hospital_payout_methods,
    lab_payout_methods,
    payout_view,
)

urlpatterns = [
    path('', payout_view, name='payout'),
    path('doctor/earnings-data/', doctor_earnings_data, name='doctor_earnings_data'),
    path('doctor/payout-methods/', doctor_payout_methods, name='doctor_payout_methods'),
    path('doctor/earnings-export/', doctor_earnings_export, name='doctor_earnings_export'),
    path('doctor/transactions/<int:bid_id>/receipt/', doctor_earnings_receipt, name='doctor_earnings_receipt'),
    path('hospital/earnings-data/', hospital_earnings_data, name='hospital_earnings_data'),
    path('hospital/payout-methods/', hospital_payout_methods, name='hospital_payout_methods'),
    path('hospital/earnings-export/', hospital_earnings_export, name='hospital_earnings_export'),
    path('lab/payout-methods/', lab_payout_methods, name='lab_payout_methods'),
    path("lab/earnings-data/", views.lab_earnings_data, name="lab_earnings_data"),
    path("lab-transaction/<int:appointment_id>/", views.lab_transaction_details, name="lab_transaction_details"),
]