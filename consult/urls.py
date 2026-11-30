from .views import consult_view
from django.urls import path

urlpatterns = [
    path('', consult_view, name='consult'),
]