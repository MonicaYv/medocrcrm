from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("services", "0007_pharmacybid_auto_expiry"),
    ]

    operations = [
        migrations.AlterField(
            model_name="pharmacybidding",
            name="bid_status",
            field=models.CharField(
                choices=[
                    ("pending", "Pending"),
                    ("accepted", "Accepted"),
                    ("rejected", "Rejected"),
                    ("cancelled", "Cancelled"),
                    ("expired", "Expired"),
                ],
                default="pending",
                max_length=20,
            ),
        ),
    ]
