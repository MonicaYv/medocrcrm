from django.db import models


class HospitalSettings(models.Model):
    hospital_id = models.PositiveBigIntegerField(unique=True)
    data = models.JSONField(default=dict)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "hospital_settings_preferences"

