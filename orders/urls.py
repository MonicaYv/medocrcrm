from django.urls import path
from . import views

urlpatterns = [
    path('', views.orders, name='orders'),
    path('api/list/', views.orders_api, name='orders_api'),
    path('invoice/<int:order_id>/', views.order_invoice, name='order_invoice'),
    path('<int:order_id>/<str:status>/', views.update_order_status, name='update_order_status'),
    path('lab/', views.lab_orders, name='lab_orders'),
]
