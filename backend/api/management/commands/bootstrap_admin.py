from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from api.models import User
from api.services import invite_staff, renew_invitation


class Command(BaseCommand):
    help = "Issue a one-day passkey invitation for the first administrator."

    def add_arguments(self, parser):
        parser.add_argument("username")

    @transaction.atomic
    def handle(self, username, **options):
        username = username.strip().lower()
        if User.objects.filter(role=User.Role.ADMIN, is_active=True, passkeys__isnull=False).exists():
            raise CommandError("An administrator is already enrolled. Use the staff dashboard.")
        user = User.objects.filter(username=username).first()
        if user:
            if user.role != User.Role.ADMIN or not user.is_active or user.passkeys.exists():
                raise CommandError("Choose a new username. This account belongs to an existing user.")
            token = renew_invitation(user)
        else:
            try:
                _, token = invite_staff(username, User.Role.ADMIN)
            except ValidationError as exc:
                raise CommandError("Use 3–30 letters, numbers, or underscores.") from exc
        self.stdout.write(token)
