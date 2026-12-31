from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("offers", "0002_doctorbidproposal"),
    ]

    operations = [
        migrations.CreateModel(
            name="PharmacyAutoBidSettings",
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
                ("pharmacy_id", models.PositiveBigIntegerField(unique=True)),
                ("settings", models.JSONField(default=dict)),
                ("updated_at", models.DateTimeField(auto_now=True)),
            ],
            options={
                "db_table": "pharmacy_auto_bid_settings",
            },
        ),
    ]
