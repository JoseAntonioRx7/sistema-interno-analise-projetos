from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.accounts.api.serializers import PersonOutput

from .. import policies
from ..models import Comment


class CommentInput(serializers.Serializer):
    body = serializers.CharField(max_length=5000)


class CommentOutput(serializers.ModelSerializer):
    """Espera `can_comment` no contexto."""

    author = PersonOutput()
    allowed_actions = serializers.SerializerMethodField()

    class Meta:
        model = Comment
        fields = ["id", "author", "body", "created_at", "edited_at", "allowed_actions"]
        read_only_fields = fields

    @extend_schema_field(
        serializers.ListField(child=serializers.ChoiceField(policies.CommentAction.choices))
    )
    def get_allowed_actions(self, comment: Comment) -> list[str]:
        return policies.comment_actions(
            self.context["request"].user, comment, can_comment=self.context["can_comment"]
        )
