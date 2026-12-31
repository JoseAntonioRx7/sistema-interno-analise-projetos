from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.accounts.api.serializers import PersonOutput
from apps.comments.api.serializers import CommentOutput
from apps.projects.api.serializers import CategoryOutput, ProjectInput
from apps.projects.models import Category, Project

from .. import policies
from ..models import Idea


class IdeaFilters(serializers.Serializer):
    search = serializers.CharField(required=False, allow_blank=True, max_length=150)
    status = serializers.ChoiceField(Idea.Status.choices, required=False)


class IdeaInput(serializers.Serializer):
    title = serializers.CharField(max_length=150)
    description = serializers.CharField(max_length=2400)
    problem = serializers.CharField(max_length=2000)
    proposed_solution = serializers.CharField(max_length=2400, allow_blank=True)
    expected_benefits = serializers.CharField(max_length=2000, allow_blank=True)
    category = serializers.PrimaryKeyRelatedField(queryset=Category.objects.all(), allow_null=True)


class IdeaUpdateInput(IdeaInput):
    version = serializers.IntegerField(help_text="A versão lida antes de editar.")


class ApproveInput(serializers.Serializer):
    potential = serializers.ChoiceField(Idea.Potential.choices)


class ConvertInput(ProjectInput):
    version = serializers.IntegerField(help_text="A versão da ideia que preencheu o formulário.")


class IdeaSummaryOutput(serializers.ModelSerializer):
    author = PersonOutput()
    potential = serializers.ChoiceField(Idea.Potential.choices, allow_null=True)

    class Meta:
        model = Idea
        fields = ["id", "title", "status", "potential", "author", "created_at"]
        read_only_fields = fields

    def to_representation(self, idea: Idea) -> dict:
        output = super().to_representation(idea)
        return output | {"potential": idea.potential or None}


class IdeaProjectOutput(serializers.ModelSerializer):
    class Meta:
        model = Project
        fields = ["id", "name"]
        read_only_fields = fields


class IdeaOutput(IdeaSummaryOutput):
    category = CategoryOutput(allow_null=True)
    evaluated_by = PersonOutput(allow_null=True)
    project = serializers.SerializerMethodField(
        help_text="O projeto criado pela conversão. Nulo também se ele foi excluído."
    )
    comments = serializers.SerializerMethodField()
    allowed_actions = serializers.SerializerMethodField()

    class Meta(IdeaSummaryOutput.Meta):
        fields = [
            *IdeaSummaryOutput.Meta.fields,
            "description",
            "problem",
            "proposed_solution",
            "expected_benefits",
            "category",
            "evaluated_by",
            "evaluated_at",
            "decision_reason",
            "project",
            "comments",
            "version",
            "allowed_actions",
        ]
        read_only_fields = fields

    @extend_schema_field(IdeaProjectOutput(allow_null=True))
    def get_project(self, idea: Idea) -> dict | None:
        project = getattr(idea, "project", None)
        return IdeaProjectOutput(project).data if project and not project.deleted_at else None

    @extend_schema_field(
        serializers.ListField(child=serializers.ChoiceField(policies.IdeaAction.choices))
    )
    def get_allowed_actions(self, idea: Idea) -> list[str]:
        return policies.idea_actions(self.context["request"].user, idea)

    @extend_schema_field(CommentOutput(many=True))
    def get_comments(self, idea: Idea) -> list:
        can_comment = policies.IdeaAction.COMMENT in self.get_allowed_actions(idea)
        context = self.context | {"can_comment": can_comment}
        return CommentOutput(idea.comments.all(), many=True, context=context).data
