from appointments import views
from django.urls import path
from django.conf import settings
from django.conf.urls.static import static
from appointments import autobid_utils

urlpatterns = [
    path('', views.appointment_view, name='appointment'),
    path("ajax/appointments/", views.ajax_appointments, name="ajax-appointments"),
    path("lab/appointments/data/", views.lab_appointments_data, name="lab-appointments-data"),
    path("lab/appointments/workflow/", views.update_lab_appointment_workflow, name="lab-appointment-workflow"),
    path("doctor/appointments/data/", views.doctor_appointments_data, name="doctor-appointments-data"),
    path("doctor/appointments/status/", views.update_doctor_appointment_status, name="doctor-appointment-status"),
    path("hospital-bookings/", views.hospital_bookings_api, name="hospital-bookings-api"),
    path("appointment-details/<int:appointment_id>/", views.appointment_details, name="appointment_details"),
    path("place-bid/", views.place_bid, name="place_bid"),
    path("reject-doctor-bid/", views.reject_doctor_bid, name="reject_doctor_bid"),
    path("autobid-toggle", autobid_utils.toggle_autobid, name="autobid-toggle"),   
    
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
