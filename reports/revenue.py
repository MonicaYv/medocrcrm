from appointments.models import HospitalAppointmentStatus


def hospital_revenue_appointments(queryset, hospital):
    return queryset.filter(
        accepted_hospital=hospital,
        status__in=(
            HospitalAppointmentStatus.ACCEPTED,
            HospitalAppointmentStatus.COMPLETED,
        ),
    )


def hospital_cancelled_revenue_appointments(queryset, hospital):
    return queryset.filter(
        accepted_hospital=hospital,
        status__in=(
            HospitalAppointmentStatus.CANCELLED,
            HospitalAppointmentStatus.NO_SHOW,
        ),
    )
