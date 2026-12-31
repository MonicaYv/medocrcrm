import logging

from django.db import transaction
from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver
from django.utils import timezone

from appointments.models import (
    DoctorAppointment,
    HospitalAppointments,
    LabAppointments,
    WalletTransaction,
)
from orders.models import UserPurchase
from donate.models import Donation
from registration.models import HospitalProfile
from services.models import (
    DoctorBidding,
    HospitalBidding,
    LabBidding,
    PharmacyBidding,
)
from dashboard.notifications import create_notification, stable_notification_reference_id

logger = logging.getLogger(__name__)


@receiver(post_save, sender=HospitalAppointments)
def hospital_booking_notification(sender, instance, created, **kwargs):
    if created:
        hospital = instance.accepted_hospital
        if hospital and hospital.is_verified:
            create_notification(
                hospital.user,
                "Booking request received",
                "A new hospital booking request was received.",
                "hospital_booking",
                instance.pk,
                preference_field="booking_updates",
            )
    elif instance.status and instance.accepted_hospital and instance.accepted_hospital.is_verified:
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
    if created and instance.hospital.is_verified:
        create_notification(instance.appointment.user, "New hospital bid", "A verified hospital submitted a bid for your appointment.", "hospital_bid", instance.pk, preference_field="offer_notifications")
    elif instance.hospital.is_verified and getattr(instance, "_previous_bid_status", None) != instance.bid_status:
        status = str(instance.bid_status).replace("_", " ").title()
        create_notification(instance.appointment.user, f"Hospital bid {status}", f"A hospital bid for your appointment is now {status.lower()}.", "hospital_bid_status", instance.pk, preference_field="offer_notifications")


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
    if created and instance.status == "Pending":
        appointment_id = instance.pk

        def submit_auto_bids():
            try:
                from services.views import process_lab_auto_bid_for_appointment

                process_lab_auto_bid_for_appointment(appointment_id)
            except Exception:
                logger.exception(
                    "Unable to process Auto Bid for lab appointment %s",
                    appointment_id,
                )

        transaction.on_commit(submit_auto_bids)

    if instance.accepted_lab and instance.accepted_lab.is_verified:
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
    if created and instance.lab.is_verified:
        create_notification(instance.appointment.user, "New lab bid", "A verified lab submitted a bid for your appointment.", "lab_bid", instance.pk, preference_field="offer_notifications")
    elif instance.lab.is_verified and getattr(instance, "_previous_bid_status", None) != instance.bid_status:
        status = str(instance.bid_status).replace("_", " ").title()
        create_notification(instance.appointment.user, f"Lab bid {status}", f"A lab bid for your appointment is now {status.lower()}.", "lab_bid_status", instance.pk, preference_field="offer_notifications")


@receiver(pre_save, sender=LabBidding)
def lab_bid_previous_status(sender, instance, **kwargs):
    if instance.pk:
        instance._previous_bid_status = (
            sender.objects.filter(pk=instance.pk).values_list("bid_status", flat=True).first()
        )


@receiver(post_save, sender=DoctorAppointment)
def doctor_booking_notification(sender, instance, created, **kwargs):
    if instance.doctor and instance.doctor.is_verified:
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
    if created and instance.doctor.is_verified:
        create_notification(instance.appointment.user, "New doctor bid", "A verified doctor submitted a bid for your appointment.", "doctor_bid", instance.pk, preference_field="offer_notifications")
    elif instance.doctor.is_verified and getattr(instance, "_previous_bid_status", None) != instance.bid_status:
        status = str(instance.bid_status).replace("_", " ").title()
        create_notification(instance.appointment.user, f"Doctor bid {status}", f"A doctor's bid for your appointment is now {status.lower()}.", "doctor_bid_status", instance.pk, preference_field="offer_notifications")


@receiver(pre_save, sender=DoctorBidding)
def doctor_bid_previous_status(sender, instance, **kwargs):
    if instance.pk:
        instance._previous_bid_status = (
            sender.objects.filter(pk=instance.pk).values_list("bid_status", flat=True).first()
        )


@receiver(post_save, sender=UserPurchase)
def pharmacy_order_notification(sender, instance, created, **kwargs):
    if not instance.assigned_pharmacy or not instance.assigned_pharmacy.is_verified:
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
    try:
        if created and instance.pharmacy.is_verified:
            create_notification(instance.order.user, "New pharmacy bid", "A verified pharmacy submitted a bid for your medicine order.", "pharmacy_bid", instance.pk, preference_field="offer_notifications")
        elif instance.pharmacy.is_verified and getattr(instance, "_previous_bid_status", None) != instance.bid_status:
            status = str(instance.bid_status).replace("_", " ").title()
            create_notification(instance.order.user, f"Pharmacy bid {status}", f"A pharmacy bid for your order is now {status.lower()}.", "pharmacy_bid_status", instance.pk, preference_field="offer_notifications")
    except Exception:
        logger.exception("Unable to notify the customer about pharmacy bid %s.", instance.pk)
    if (
        not created
        and instance.is_auto_bid
        and instance.bid_status == "accepted"
        and getattr(instance, "_previous_bid_status", None) != instance.bid_status
    ):
        try:
            from offers.models import PharmacyAutoBidSettings

            settings_record = PharmacyAutoBidSettings.objects.filter(
                pharmacy_id=instance.pharmacy_id
            ).only("settings").first()
            settings_data = settings_record.settings if settings_record else {}
            notifications = settings_data.get("notifications", {})
            if isinstance(notifications, dict) and notifications.get("notify_won") is True:
                create_notification(
                    instance.pharmacy.user,
                    "Auto Bid accepted",
                    f"Your automatic bid for order #{instance.order_id} was accepted.",
                    "pharmacy_auto_bid_won",
                    instance.pk,
                    preference_field="offer_notifications",
                )
        except Exception:
            logger.exception(
                "Unable to notify pharmacy that Auto Bid %s was accepted.",
                instance.pk,
            )


@receiver(pre_save, sender=PharmacyBidding)
def pharmacy_bid_previous_status(sender, instance, **kwargs):
    if instance.pk:
        instance._previous_bid_status = (
            sender.objects.filter(pk=instance.pk).values_list("bid_status", flat=True).first()
        )


@receiver(post_save, sender=Donation)
def donation_notification(sender, instance, created, **kwargs):
    if created and instance.payment_status == "Success":
        create_notification(
            instance.ngopost.user,
            "New donation received",
            f"A donation of Rs. {instance.amount} was made to '{instance.ngopost.header}'.",
            "donation",
            instance.pk,
            preference_field="payment_notifications",
        )


@receiver(pre_save, sender=HospitalProfile)
def hospital_document_previous_state(sender, instance, **kwargs):
    if instance.pk:
        previous = (
            sender.objects.filter(pk=instance.pk)
            .values(
                "verification_status",
                "registration_doc_virus_scanned",
                "aadhar_doc_virus_scanned",
                "pan_doc_virus_scanned",
            )
            .first()
        )
        instance._previous_doc_state = previous or {}


@receiver(post_save, sender=HospitalProfile)
def hospital_document_status_notification(sender, instance, created, **kwargs):
    if created or not getattr(instance, "user_id", None):
        return
    prev = getattr(instance, "_previous_doc_state", None)
    if not isinstance(prev, dict) or not prev:
        return

    old_status = str(prev.get("verification_status") or "").strip().lower()
    new_status = str(instance.verification_status or "").strip().lower()
    if new_status != old_status and new_status in {"approved", "rejected"}:
        title = (
            "Document verification approved"
            if new_status == "approved"
            else "Document verification rejected"
        )
        message = (
            "Your hospital KYC documents have been approved."
            if new_status == "approved"
            else (
                f"Your hospital KYC documents were rejected: {instance.rejection_reason}"
                if getattr(instance, "rejection_reason", "")
                else "Your hospital KYC documents were rejected. Please review and re-upload."
            )
        )
        ref_id = stable_notification_reference_id(
            "hospital_verification", instance.pk, new_status, timezone.now().isoformat()
        )
        create_notification(
            instance.user,
            title,
            message,
            "document",
            ref_id,
            preference_field="document_notifications",
        )

    doc_scan_labels = (
        ("registration_doc_virus_scanned", "Hospital Registration License"),
        ("aadhar_doc_virus_scanned", "Admin Identity Proof"),
        ("pan_doc_virus_scanned", "Hospital PAN Document"),
    )
    for field_name, label in doc_scan_labels:
        if not prev.get(field_name) and getattr(instance, field_name, False):
            ref_id = stable_notification_reference_id(
                "hospital_doc_verified", instance.pk, field_name, timezone.now().isoformat()
            )
            create_notification(
                instance.user,
                f"Document verified: {label}",
                f"{label} passed verification checks.",
                "document",
                ref_id,
                preference_field="document_notifications",
            )
