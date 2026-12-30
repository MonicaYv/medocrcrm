from django.db import migrations


def add_expired_bid_status(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return

    with schema_editor.connection.cursor() as cursor:
        cursor.execute("SELECT to_regtype(%s)", ["labbidstatus"])
        if cursor.fetchone()[0] is not None:
            cursor.execute(
                "ALTER TYPE labbidstatus ADD VALUE IF NOT EXISTS 'expired'"
            )


class Migration(migrations.Migration):

    dependencies = [
        ("services", "0005_alter_labbidding_bid_status"),
    ]

    operations = [
        migrations.RunPython(add_expired_bid_status, migrations.RunPython.noop),
    ]
