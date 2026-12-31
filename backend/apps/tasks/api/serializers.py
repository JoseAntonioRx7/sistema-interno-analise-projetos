from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.accounts.api.serializers import PersonOutput
from apps.comments.api.serializers import CommentOutput
from apps.projects.models import Project

from .. import policies, selectors
from ..models import Task


class TaskInput(serializers.Serializer):
    title = serializers.CharField(max_length=150)
    description = serializers.CharField(max_length=5000, allow_blank=True)
    priority = serializers.ChoiceField(Project.Priority.choices)
    assignee_id = serializers.IntegerField(allow_null=True)
    start_date = serializers.DateField(allow_null=True)
    due_date = serializers.DateField(allow_null=True)


class TaskUpdateInput(TaskInput):
    version = serializers.IntegerField(help_text="A versão lida antes de editar.")


class TaskMoveInput(serializers.Serializer):
    status = serializers.ChoiceField(Task.Status.choices)


class TaskSummaryOutput(serializers.ModelSerializer):
    """Espera `memberships` no contexto: os projetos em que a pessoa conectada colabora."""

    assignee = PersonOutput(allow_null=True)
    days_late = serializers.IntegerField()
    comment_count = serializers.IntegerField()
    allowed_actions = serializers.SerializerMethodField()

    class Meta:
        model = Task
        fields = [
            "id",
            "title",
            "status",
            "priority",
            "assignee",
            "due_date",
            "days_late",
            "completed_at",
            "comment_count",
            "allowed_actions",
        ]
        read_only_fields = fields

    @extend_schema_field(
        serializers.ListField(child=serializers.ChoiceField(policies.TaskAction.choices))
    )
    def get_allowed_actions(self, task: Task) -> list[str]:
        member = task.project_id in self.context["memberships"]
        return policies.task_actions(self.context["request"].user, task, member=member)


class TaskProjectOutput(serializers.ModelSerializer):
    class Meta:
        model = Project
        fields = ["id", "name", "planned_end"]
        read_only_fields = fields


class MyTaskOutput(TaskSummaryOutput):
    project = TaskProjectOutput()

    class Meta(TaskSummaryOutput.Meta):
        fields = [*TaskSummaryOutput.Meta.fields, "project"]
        read_only_fields = fields


class TaskOutput(MyTaskOutput):
    created_by = PersonOutput()
    assignees = serializers.SerializerMethodField(
        help_text="Quem a pessoa conectada pode escolher como responsável."
    )
    comments = serializers.SerializerMethodField()

    class Meta(MyTaskOutput.Meta):
        fields = [
            *MyTaskOutput.Meta.fields,
            "description",
            "start_date",
            "created_by",
            "created_at",
            "version",
            "assignees",
            "comments",
        ]
        read_only_fields = fields

    @extend_schema_field(PersonOutput(many=True))
    def get_assignees(self, task: Task) -> list:
        people = selectors.assignable(self.context["request"].user, task.project)
        return PersonOutput(people, many=True).data

    @extend_schema_field(CommentOutput(many=True))
    def get_comments(self, task: Task) -> list:
        can_comment = policies.TaskAction.COMMENT in self.get_allowed_actions(task)
        context = self.context | {"can_comment": can_comment}
        return CommentOutput(task.comments.all(), many=True, context=context).data


class ProjectTasksOutput(serializers.Serializer):
    can_create = serializers.BooleanField()
    assignees = PersonOutput(
        many=True, help_text="Quem a pessoa conectada pode escolher como responsável."
    )
    tasks = TaskSummaryOutput(many=True)
