from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from api.models import User


class Command(BaseCommand):
    help = "Activate a locally verified, passkey-registered account as the first administrator."

    def add_arguments(self, parser):
        parser.add_argument("username")

    @transaction.atomic
    def handle(self, username, **options):
        if User.objects.filter(role=User.Role.ADMIN, is_active=True, passkeys__isnull=False).exists():
            raise CommandError("An administrator is already active. Use the staff dashboard.")
        user = User.objects.select_for_update().filter(username=username.strip().lower()).first()
        if user is None or not user.passkeys.exists() or not (user.awaiting_activation or user.is_active):
            raise CommandError("Register this username and passkey first. Disabled accounts cannot be promoted here.")
        user.role = User.Role.ADMIN
        user.is_active = True
        user.awaiting_activation = False
        user.save(update_fields=["role", "is_active", "awaiting_activation"])
        self.stdout.write(f"Administrator {user.username} is ready to sign in.")
