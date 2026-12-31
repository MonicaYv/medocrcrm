from django.db import models


class HospitalBidDraft(models.Model):
    hospital_id = models.PositiveBigIntegerField()
    appointment_id = models.PositiveBigIntegerField()
    bid_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
    )
    available_date = models.DateField(null=True, blank=True)
    available_time = models.TimeField(null=True, blank=True)
    department = models.CharField(max_length=150, blank=True)
    remarks = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "hospital_bid_drafts"
        constraints = [
            models.UniqueConstraint(
                fields=("hospital_id", "appointment_id"),
                name="uq_hospital_bid_draft_appointment",
            ),
        ]


class HospitalBidMetadata(models.Model):
    bid_id = models.PositiveBigIntegerField(unique=True)
    available_date = models.DateField(null=True, blank=True)
    available_time = models.TimeField(null=True, blank=True)
    department = models.CharField(max_length=150, blank=True)

    class Meta:
        db_table = "hospital_bid_metadata"


class HospitalAutoBidSettings(models.Model):
    hospital_id = models.PositiveBigIntegerField(unique=True)
    settings = models.JSONField(default=dict)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "hospital_auto_bid_settings"


class PharmacyAutoBidSettings(models.Model):
    pharmacy_id = models.PositiveBigIntegerField(unique=True)
    settings = models.JSONField(default=dict)
    enabled_since = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "pharmacy_auto_bid_settings"


class DoctorBidProposal(models.Model):
    bid = models.OneToOneField(
        "services.DoctorBidding",
        on_delete=models.CASCADE,
        related_name="offer_proposal",
    )
    consultation_mode = models.CharField(max_length=100)
    proposed_date_time = models.DateTimeField(null=True, blank=True)
    note_to_patient = models.TextField(blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "offers_doctor_bid_proposal"
