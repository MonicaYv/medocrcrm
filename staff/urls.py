from django.urls import path
from . import views
from django.conf import settings
from django.conf.urls.static import static

urlpatterns = [
    path('', views.staffs, name='staffs'),

    path('hospital/doctors/save/', views.save_hospital_doctor, name='save_hospital_doctor'),
    path('hospital/doctors/list/', views.get_hospital_doctors, name='get_hospital_doctors'),
    path('hospital/doctors/attendance/', views.update_doctor_attendance, name='update_doctor_attendance'),
    path('hospital/doctors/<int:doctor_id>/delete/', views.delete_hospital_doctor, name='delete_hospital_doctor'),
    path('add-technician/', views.add_technician, name='add_technician'),
    path('get-technicians/', views.get_technicians, name='get_technicians'),
    path(
    "hospital/doctors/<int:doctor_id>/",
    views.doctor_details,
    name="doctor_details"
),
]
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
