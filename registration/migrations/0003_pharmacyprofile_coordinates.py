from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("registration", "0002_doctoreducationmap_doctorprofile_other_education_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="pharmacyprofile",
            name="latitude",
            field=models.FloatField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="pharmacyprofile",
            name="longitude",
            field=models.FloatField(blank=True, null=True),
        ),
    ]
