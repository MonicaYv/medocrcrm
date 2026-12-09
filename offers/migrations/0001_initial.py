from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = []

    operations = [
        migrations.CreateModel(
            name="HospitalBidDraft",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("hospital_id", models.PositiveBigIntegerField()),
                ("appointment_id", models.PositiveBigIntegerField()),
                (
                    "bid_amount",
                    models.DecimalField(
                        blank=True,
                        decimal_places=2,
                        max_digits=10,
                        null=True,
                    ),
                ),
                ("available_date", models.DateField(blank=True, null=True)),
                ("available_time", models.TimeField(blank=True, null=True)),
                ("department", models.CharField(blank=True, max_length=150)),
                ("remarks", models.CharField(blank=True, max_length=255)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
            ],
            options={
                "db_table": "hospital_bid_drafts",
                "constraints": [
                    models.UniqueConstraint(
                        fields=("hospital_id", "appointment_id"),
                        name="uq_hospital_bid_draft_appointment",
                    )
                ],
            },
        ),
        migrations.CreateModel(
            name="HospitalBidMetadata",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("bid_id", models.PositiveBigIntegerField(unique=True)),
                ("available_date", models.DateField(blank=True, null=True)),
                ("available_time", models.TimeField(blank=True, null=True)),
                ("department", models.CharField(blank=True, max_length=150)),
            ],
            options={"db_table": "hospital_bid_metadata"},
        ),
        migrations.CreateModel(
            name="HospitalAutoBidSettings",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("hospital_id", models.PositiveBigIntegerField(unique=True)),
                ("settings", models.JSONField(default=dict)),
                ("updated_at", models.DateTimeField(auto_now=True)),
            ],
            options={"db_table": "hospital_auto_bid_settings"},
        ),
    ]
