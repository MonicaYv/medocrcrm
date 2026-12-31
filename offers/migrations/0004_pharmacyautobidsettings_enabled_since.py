from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("offers", "0003_pharmacyautobidsettings"),
    ]

    operations = [
        migrations.AddField(
            model_name="pharmacyautobidsettings",
            name="enabled_since",
            field=models.DateTimeField(blank=True, null=True),
        ),
    ]
