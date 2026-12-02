from django.db import migrations, models


def expire_old_signups(apps, schema_editor):
    # Existing signed-in sessions and registered credentials remain valid.
    apps.get_model("api", "Ceremony").objects.using(schema_editor.connection.alias).filter(operation="signup").delete()


class Migration(migrations.Migration):
    dependencies = [("api", "0004_require_protected_items")]
    operations = [
        migrations.AddField("user", "awaiting_activation", models.BooleanField(default=False)),
        migrations.RunPython(expire_old_signups, migrations.RunPython.noop),
        migrations.RemoveField("ceremony", "enrollment_digest"),
        migrations.RemoveField("user", "enrollment_digest"),
        migrations.RemoveField("user", "enrollment_expires"),
    ]
