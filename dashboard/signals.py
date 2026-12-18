from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver

from appointments.models import (
    DoctorAppointment,
    HospitalAppointments,
    LabAppointments,
    WalletTransaction,
)
from orders.models import UserPurchase
from services.models import (
    DoctorBidding,
    HospitalBidding,
    LabBidding,
    PharmacyBidding,
)
from dashboard.notifications import create_notification


@receiver(post_save, sender=HospitalAppointments)
def hospital_booking_notification(sender, instance, created, **kwargs):
    if created:
        hospital = instance.accepted_hospital
        if hospital:
            create_notification(
                hospital.user,
                "Booking request received",
                "A new hospital booking request was received.",
                "hospital_booking",
                instance.pk,
                preference_field="booking_updates",
            )
    elif instance.status and instance.accepted_hospital:
        status = str(instance.status).replace("_", " ").title()
        create_notification(
            instance.accepted_hospital.user,
            f"Booking {status}",
            f"A hospital booking is now {status.lower()}.",
            "hospital_booking_status",
            instance.pk,
            preference_field="booking_updates",
        )


@receiver(post_save, sender=HospitalBidding)
def hospital_bid_notification(sender, instance, created, **kwargs):
    if created:
        create_notification(
            instance.hospital.user,
            "Bid submitted",
            "Your hospital bid was submitted successfully.",
            "hospital_bid",
            instance.pk,
            preference_field="offer_notifications",
        )
    elif getattr(instance, "_previous_bid_status", None) != instance.bid_status:
        status = str(instance.bid_status).replace("_", " ").title()
        create_notification(
            instance.hospital.user,
            f"Bid {status}",
            f"Your hospital bid is now {status.lower()}.",
            "hospital_bid_status",
            instance.pk,
            preference_field="offer_notifications",
        )


@receiver(pre_save, sender=HospitalBidding)
def hospital_bid_previous_status(sender, instance, **kwargs):
    if instance.pk:
        previous = sender.objects.filter(pk=instance.pk).values_list("bid_status", flat=True).first()
        instance._previous_bid_status = previous


@receiver(post_save, sender=WalletTransaction)
def wallet_payment_notification(sender, instance, created, **kwargs):
    if not created:
        return
    if getattr(instance.user, "user_type", None) not in {"hospital", "lab", "doctor", "pharmacy"}:
        return
    transaction_type = str(instance.transaction_type or "").upper()
    title = "Payment successful" if transaction_type in {"CREDIT", "RECHARGE", "ADD"} else "Payment transaction"
    message = f"{transaction_type.title()} transaction of Rs. {instance.amount} recorded."
    create_notification(
        instance.user,
        title,
        message,
        "payment",
        instance.pk,
        preference_field="payment_notifications",
    )


@receiver(post_save, sender=LabAppointments)
def lab_booking_notification(sender, instance, created, **kwargs):
    if instance.accepted_lab:
        status = str(instance.status or ("Pending" if created else "")).replace("_", " ").title()
        if created or status:
            create_notification(
                instance.accepted_lab.user,
                "Test booking received" if created else f"Test booking {status}",
                "A new lab test booking was received."
                if created
                else f"The lab test booking is now {status.lower()}.",
                "lab_booking",
                instance.pk,
                preference_field="booking_updates",
            )


@receiver(post_save, sender=LabBidding)
def lab_bid_notification(sender, instance, created, **kwargs):
    if created:
        create_notification(
            instance.lab.user,
            "Bid submitted",
            "Your lab bid was submitted successfully.",
            "lab_bid",
            instance.pk,
            preference_field="offer_notifications",
        )
    elif getattr(instance, "_previous_bid_status", None) != instance.bid_status:
        status = str(instance.bid_status).replace("_", " ").title()
        create_notification(
            instance.lab.user,
            f"Bid {status}",
            f"Your lab bid is now {status.lower()}.",
            "lab_bid_status",
            instance.pk,
            preference_field="offer_notifications",
        )


@receiver(pre_save, sender=LabBidding)
def lab_bid_previous_status(sender, instance, **kwargs):
    if instance.pk:
        instance._previous_bid_status = (
            sender.objects.filter(pk=instance.pk).values_list("bid_status", flat=True).first()
        )


@receiver(post_save, sender=DoctorAppointment)
def doctor_booking_notification(sender, instance, created, **kwargs):
    if instance.doctor:
        status = str(instance.status or ("Pending" if created else "")).replace("_", " ").title()
        if created or status:
            create_notification(
                instance.doctor.user,
                "Appointment request received" if created else f"Appointment {status}",
                "A new doctor appointment request was received."
                if created
                else f"The doctor appointment is now {status.lower()}.",
                "doctor_booking",
                instance.pk,
                preference_field="booking_updates",
            )


@receiver(post_save, sender=DoctorBidding)
def doctor_bid_notification(sender, instance, created, **kwargs):
    if created:
        create_notification(
            instance.doctor.user,
            "Bid submitted",
            "Your doctor bid was submitted successfully.",
            "doctor_bid",
            instance.pk,
            preference_field="offer_notifications",
        )
    elif getattr(instance, "_previous_bid_status", None) != instance.bid_status:
        status = str(instance.bid_status).replace("_", " ").title()
        create_notification(
            instance.doctor.user,
            f"Bid {status}",
            f"Your doctor bid is now {status.lower()}.",
            "doctor_bid_status",
            instance.pk,
            preference_field="offer_notifications",
        )


@receiver(pre_save, sender=DoctorBidding)
def doctor_bid_previous_status(sender, instance, **kwargs):
    if instance.pk:
        instance._previous_bid_status = (
            sender.objects.filter(pk=instance.pk).values_list("bid_status", flat=True).first()
        )


@receiver(post_save, sender=UserPurchase)
def pharmacy_order_notification(sender, instance, created, **kwargs):
    if not instance.assigned_pharmacy:
        return
    status = str(instance.order_status or "").replace("_", " ").title()
    create_notification(
        instance.assigned_pharmacy.user,
        "New order received" if created else f"Order {status}",
        f"A new pharmacy order was received."
        if created
        else f"Pharmacy order #{instance.pk} is now {status.lower()}.",
        "pharmacy_order",
        instance.pk,
        preference_field="order_notifications",
    )


@receiver(post_save, sender=PharmacyBidding)
def pharmacy_bid_notification(sender, instance, created, **kwargs):
    if created:
        create_notification(
            instance.pharmacy.user,
            "Bid submitted",
            "Your pharmacy bid was submitted successfully.",
            "pharmacy_bid",
            instance.pk,
            preference_field="offer_notifications",
        )
    elif getattr(instance, "_previous_bid_status", None) != instance.bid_status:
        status = str(instance.bid_status).replace("_", " ").title()
        create_notification(
            instance.pharmacy.user,
            f"Bid {status}",
            f"Your pharmacy bid is now {status.lower()}.",
            "pharmacy_bid_status",
            instance.pk,
            preference_field="offer_notifications",
        )


@receiver(pre_save, sender=PharmacyBidding)
def pharmacy_bid_previous_status(sender, instance, **kwargs):
    if instance.pk:
        instance._previous_bid_status = (
            sender.objects.filter(pk=instance.pk).values_list("bid_status", flat=True).first()
        )
