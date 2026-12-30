from django.urls import path
from . import views

urlpatterns = [
    path('', views.services, name='services'),

    # LAB
    path('add-services', views.save_lab_services, name='add_services'),
    path('get-services/', views.get_lab_services, name='get_lab_services'),
    path('delete-service/<str:service_type>/<int:service_id>/',views.delete_lab_service,name='delete_lab_service'),
    path('update-service/<str:service_type>/<int:service_id>/',views.update_lab_service,name='update_lab_service'),
    # LAB BIDDING
    path('lab-bidding/new-requests/', views.get_lab_new_requests, name='get_lab_new_requests'),
    path('lab-bidding/submit/<int:appointment_id>/', views.submit_lab_bid, name='submit_lab_bid'),
    path('lab-bidding/my-bids/', views.get_lab_my_bids, name='get_lab_my_bids'),

    path('lab-bidding/update/<int:bid_id>/', views.update_lab_bid, name='update_lab_bid'),
    path('lab-bidding/cancel/<int:bid_id>/', views.cancel_lab_bid, name='cancel_lab_bid'),
    path('lab-bidding/details/<int:bid_id>/', views.get_lab_bid_details, name='get_lab_bid_details'),
    path('lab-bidding/assign-collector/<int:bid_id>/', views.save_lab_collector_assignment, name='save_lab_collector_assignment'),
    path('lab-bidding/accepted-orders/', views.get_lab_accepted_orders, name='get_lab_accepted_orders'),
    path('lab-bidding/completed-orders/', views.get_lab_completed_orders, name='get_lab_completed_orders'),
    path('lab-bidding/auto-bid-settings/', views.get_lab_auto_bid_settings, name='get_lab_auto_bid_settings'),
    path('lab-bidding/auto-bid-settings/save/', views.save_lab_auto_bid_settings, name='save_lab_auto_bid_settings'),
    path("import-tests/", views.import_lab_tests, name="import_lab_tests"),
    path("download-template/", views.download_lab_tests_template, name="download_lab_tests_template"),
    # DOCTOR
    path('services/add-doctor-services/', views.save_doctor_services, name='save_doctor_services'),
    path('doctor-services/', views.get_doctor_services, name='get_doctor_services'),
    path('doctor-service/<str:service_type>/<int:service_id>/delete/',views.delete_doctor_service,name='delete_doctor_service'
),

    # PHARMACY
    path('pharmacy/medicines/', views.get_pharmacy_medicines, name='get_pharmacy_medicines'),
    path('pharmacy/medicines/save/', views.save_pharmacy_medicines, name='save_pharmacy_medicines'),
    path('pharmacy/medicines/<int:medicine_id>/update/', views.update_pharmacy_medicine, name='update_pharmacy_medicine'),
    path('pharmacy/medicines/<int:medicine_id>/delete/', views.delete_pharmacy_medicine, name='delete_pharmacy_medicine'),
    path('pharmacy/dropdowns/', views.pharmacy_dropdowns, name='pharmacy_dropdowns'),

    # HOSPITAL
    path('hospital/services/', views.get_hospital_services, name='get_hospital_services'),
    path('hospital/services/save/', views.save_hospital_services, name='save_hospital_services'),
    path('hospital/category-services/', views.get_hospital_category_services, name='get_hospital_category_services'),
    path('hospital/services/<int:rate_id>/delete/', views.delete_hospital_service, name='delete_hospital_service'),
    path('hospital/services/<int:rate_id>/status/', views.change_hospital_service_status, name='change_hospital_service_status'),
    path('hospital/rooms/<int:rate_id>/delete/', views.delete_hospital_room, name='delete_hospital_room'),
    path('hospital/beds/facilities-api/', views.hospital_bed_facilities_api, name='hospital_bed_facilities_api'),
]
