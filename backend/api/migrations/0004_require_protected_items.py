from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("api", "0003_protect_inventory")]
    operations = [
        migrations.AlterField("inventoryitem", "ciphertext", models.BinaryField()),
        migrations.AlterField("inventoryitem", "fingerprint", models.CharField(max_length=64, unique=True)),
        migrations.AddConstraint("inventoryitem", models.CheckConstraint(
            condition=models.Q(state__in=["available", "assigned", "invalidated"]), name="valid_item_state")),
        migrations.RemoveField("inventoryitem", "url"),
    ]
