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
