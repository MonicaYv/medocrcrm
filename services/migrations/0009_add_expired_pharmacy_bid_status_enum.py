from django.db import migrations


def add_expired_pharmacy_bid_status(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return

    with schema_editor.connection.cursor() as cursor:
        cursor.execute("SELECT to_regtype(%s)", ["bidstatus"])
        if cursor.fetchone()[0] is not None:
            cursor.execute(
                "ALTER TYPE bidstatus ADD VALUE IF NOT EXISTS 'expired'"
            )


class Migration(migrations.Migration):

    dependencies = [
        ("services", "0008_alter_pharmacybidding_bid_status"),
    ]

    operations = [
        migrations.RunPython(
            add_expired_pharmacy_bid_status,
            migrations.RunPython.noop,
        ),
    ]
