from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("coupon", "0003_alter_coupon_city_alter_coupon_image_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="coupon",
            name="copy_count",
            field=models.PositiveIntegerField(default=0),
        ),
    ]
