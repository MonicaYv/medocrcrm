from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("payout", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="DoctorPayoutMethod",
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
                ("doctor_id", models.PositiveBigIntegerField(db_index=True)),
                ("bank_name", models.CharField(max_length=120)),
                ("account_holder_name", models.CharField(max_length=180)),
                ("account_last4", models.CharField(max_length=4)),
                ("ifsc_code", models.CharField(max_length=11)),
                (
                    "account_type",
                    models.CharField(
                        choices=[
                            ("Savings", "Savings"),
                            ("Current", "Current"),
                            ("NRI", "NRI"),
                        ],
                        max_length=10,
                    ),
                ),
                (
                    "status",
                    models.CharField(
                        default="Pending verification", max_length=24
                    ),
                ),
                ("is_default", models.BooleanField(default=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
            ],
            options={
                "db_table": "doctor_payout_methods",
                "ordering": ["-is_default", "created_at"],
            },
        ),
    ]
