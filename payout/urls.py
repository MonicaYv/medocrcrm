from django.urls import path
from .views import (
    hospital_earnings_data,
    hospital_earnings_export,
    hospital_payout_methods,
    payout_view,
)

urlpatterns = [
    path('', payout_view, name='payout'),
    path('hospital/earnings-data/', hospital_earnings_data, name='hospital_earnings_data'),
    path('hospital/payout-methods/', hospital_payout_methods, name='hospital_payout_methods'),
    path('hospital/earnings-export/', hospital_earnings_export, name='hospital_earnings_export'),
]