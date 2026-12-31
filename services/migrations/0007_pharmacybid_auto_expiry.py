from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("services", "0006_add_expired_labbidstatus_enum"),
    ]

    operations = [
        migrations.AddField(
            model_name="pharmacybidding",
            name="is_auto_bid",
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name="pharmacybidding",
            name="expires_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
    ]
