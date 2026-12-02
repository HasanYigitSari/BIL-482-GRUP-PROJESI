from django.db import migrations, models
import django.db.models.deletion

from api.inventory.protection import protect


def migrate_demo_items(apps, schema_editor):
    db = schema_editor.connection.alias
    items = apps.get_model("api", "InventoryItem").objects.using(db)
    for item in items.only("pk", "url").order_by("pk").iterator():
        items.filter(pk=item.pk).update(**protect(item.url))
    items.filter(order__isnull=False).update(state="assigned")


class Migration(migrations.Migration):
    dependencies = [("api", "0002_inventory")]
    operations = [
        migrations.AddField("user", "role", models.CharField(max_length=16, default="viewer", choices=[
            ("viewer", "Viewer"), ("operator", "Operator"), ("administrator", "Administrator")])),
        migrations.AddField("user", "enrollment_digest", models.CharField(max_length=64, blank=True)),
        migrations.AddField("user", "enrollment_expires", models.DateTimeField(null=True, blank=True)),
        migrations.AddField("ceremony", "enrollment_digest", models.CharField(max_length=64, blank=True)),
        migrations.AlterField("inventoryitem", "acquisition", models.OneToOneField(
            to="api.acquisitionjob", related_name="item", on_delete=django.db.models.deletion.PROTECT, null=True, blank=True)),
        migrations.AlterField("inventoryitem", "provider_reference", models.CharField(max_length=200, null=True, blank=True)),
        migrations.AddField("inventoryitem", "state", models.CharField(max_length=12, default="available", choices=[
            ("available", "Available"), ("assigned", "Assigned"), ("invalidated", "Invalidated")])),
        migrations.AddField("inventoryitem", "ciphertext", models.BinaryField(null=True)),
        migrations.AddField("inventoryitem", "fingerprint", models.CharField(max_length=64, null=True)),
        migrations.RunPython(migrate_demo_items),
    ]
