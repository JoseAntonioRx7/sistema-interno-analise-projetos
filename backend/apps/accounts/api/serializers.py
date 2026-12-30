from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .. import policies
from ..models import User

PASSWORD_LIMITS = {"max_length": 128, "trim_whitespace": False}


class LoginInput(serializers.Serializer):
    email = serializers.CharField(max_length=254)
    password = serializers.CharField(**PASSWORD_LIMITS)


class LinkInput(serializers.Serializer):
    key = serializers.CharField(max_length=200)


class SetPasswordInput(LinkInput):
    password = serializers.CharField(**PASSWORD_LIMITS)


class ChangePasswordInput(serializers.Serializer):
    current_password = serializers.CharField(**PASSWORD_LIMITS)
    password = serializers.CharField(**PASSWORD_LIMITS)


class UserInput(serializers.Serializer):
    full_name = serializers.CharField(max_length=150)
    email = serializers.EmailField(max_length=254)
    role = serializers.ChoiceField(choices=User.Role.choices)


class LinkOwnerOutput(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["full_name", "email"]
        read_only_fields = fields


class PersonOutput(serializers.ModelSerializer):
    """O mínimo para identificar alguém em um projeto."""

    class Meta:
        model = User
        fields = ["id", "full_name"]
        read_only_fields = fields


class MeOutput(serializers.ModelSerializer):
    permissions = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "full_name", "email", "role", "permissions"]
        read_only_fields = fields

    @extend_schema_field(
        serializers.ListField(child=serializers.ChoiceField(policies.Permission.choices))
    )
    def get_permissions(self, user: User) -> list[str]:
        return policies.permissions_of(user)


class UserOutput(serializers.ModelSerializer):
    status = serializers.ChoiceField(choices=User.Status.choices, read_only=True)
    allowed_actions = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "full_name", "email", "role", "status", "last_login", "allowed_actions"]
        read_only_fields = fields

    @extend_schema_field(
        serializers.ListField(child=serializers.ChoiceField(policies.UserAction.choices))
    )
    def get_allowed_actions(self, user: User) -> list[str]:
        return policies.user_actions(self.context["request"].user, user)


class AccessLinkOutput(serializers.Serializer):
    path = serializers.CharField(help_text="Caminho a ser aberto no mesmo endereço do sistema.")
    expires_at = serializers.DateTimeField()


class InviteOutput(serializers.Serializer):
    user = UserOutput()
    link = AccessLinkOutput()
