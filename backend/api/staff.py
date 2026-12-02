from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import Exists, OuterRef
from rest_framework import serializers
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.response import Response

from .errors import AuthError
from .models import Passkey, User
from .permissions import AdministratorAccess
from .serializers import SignupSerializer
from .services import invite_staff, renew_invitation
from .views import AuthView


class CreateStaffSerializer(SignupSerializer):
    role = serializers.ChoiceField(choices=User.Role.choices)


class StaffUpdateSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=User.Role.choices, required=False)
    is_active = serializers.BooleanField(required=False)
    renew_invitation = serializers.BooleanField(required=False)


class StaffView(AuthView):
    permission_classes = [AdministratorAccess]

    def get(self, request):
        accounts = User.objects.annotate(enrolled=Exists(Passkey.objects.filter(user_id=OuterRef("pk"))))
        return Response({"staff": list(accounts.order_by("username").values("id", "username", "role", "is_active", "enrolled"))})

    def post(self, request):
        data = CreateStaffSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        try:
            user, invitation = invite_staff(**data.validated_data)
        except (ValidationError, IntegrityError) as exc:
            raise AuthError("staff_conflict", "That username is already in use.", 409) from exc
        return Response({"id": user.pk, "username": user.username, "invitation": invitation}, status=201)


class StaffDetailView(AuthView):
    permission_classes = [AdministratorAccess]

    @transaction.atomic
    def post(self, request, pk):
        data = StaffUpdateSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        if pk == request.user.pk:
            raise AuthError("own_account", "Use another administrator to edit your own account.", 409)
        # Lock both rows in stable order, including when two admins edit each other.
        users = User.objects.select_for_update().filter(pk__in=[pk, request.user.pk]).order_by("pk")
        locked = {user.pk: user for user in users}
        actor = locked[request.user.pk]
        if not actor.is_active or actor.role != User.Role.ADMIN:
            raise PermissionDenied()
        user = locked.get(pk)
        if user is None:
            raise NotFound("Staff account not found.")
        changes = data.validated_data
        user.role = changes.get("role", user.role)
        user.is_active = changes.get("is_active", user.is_active)
        if not user.is_active:
            user.set_unusable_password()  # Invalidate old sessions even after reactivation.
            user.enrollment_digest = ""
            user.enrollment_expires = None
        user.save()
        result = {"id": user.pk, "role": user.role, "is_active": user.is_active}
        if changes.get("renew_invitation"):
            if not user.is_active or user.passkeys.exists():
                raise AuthError("already_enrolled", "Only active staff awaiting enrollment can receive an invitation.", 409)
            result["invitation"] = renew_invitation(user)
        return Response(result)
