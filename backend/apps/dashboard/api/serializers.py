from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.accounts.api.serializers import PersonOutput
from apps.activity.models import ActivityLog
from apps.projects.api.serializers import (
    ActivityOutput,
    ProjectSummaryOutput,
    previous_people,
)
from apps.projects.models import Project
from apps.tasks.models import Task

from ..selectors import AttentionReason


class DashboardFilters(serializers.Serializer):
    leader = serializers.IntegerField(required=False)
    status = serializers.ChoiceField(Project.Status.choices, required=False)
    priority = serializers.ChoiceField(Project.Priority.choices, required=False)
    days = serializers.IntegerField(
        min_value=1,
        max_value=366,
        default=30,
        help_text="Dias, contando hoje, para o que foi concluído. O restante é a situação atual.",
    )


class TotalsOutput(serializers.Serializer):
    in_progress = serializers.IntegerField()
    available = serializers.IntegerField()
    on_hold = serializers.IntegerField()
    blocked = serializers.IntegerField()
    late = serializers.IntegerField()
    open_tasks = serializers.IntegerField()
    late_tasks = serializers.IntegerField()


class AttentionOutput(ProjectSummaryOutput):
    reasons = serializers.ListField(
        child=serializers.ChoiceField(AttentionReason.choices),
        help_text="Da mais urgente em diante.",
    )
    days_left = serializers.IntegerField(allow_null=True)
    days_in_status = serializers.IntegerField()

    class Meta(ProjectSummaryOutput.Meta):
        fields = [
            *ProjectSummaryOutput.Meta.fields,
            "reasons",
            "days_left",
            "days_in_status",
            "status_reason",
        ]
        read_only_fields = fields


class NamedProjectOutput(serializers.ModelSerializer):
    class Meta:
        model = Project
        fields = ["id", "name"]
        read_only_fields = fields


class UpcomingTaskOutput(serializers.ModelSerializer):
    assignee = PersonOutput(allow_null=True)

    class Meta:
        model = Task
        fields = ["id", "title", "assignee"]
        read_only_fields = fields


class UpcomingOutput(serializers.Serializer):
    due_date = serializers.DateField()
    days_left = serializers.IntegerField()
    project = NamedProjectOutput()
    task = UpcomingTaskOutput(allow_null=True, help_text="Nulo quando o prazo é do projeto.")


class CompletedOutput(serializers.Serializer):
    projects = serializers.IntegerField()
    tasks = serializers.IntegerField()
    on_time = serializers.IntegerField(help_text="Projetos concluídos até o prazo original.")
    with_deadline = serializers.IntegerField(
        help_text="Projetos concluídos que tinham prazo original: a base de `on_time`."
    )


class RecentActivityOutput(ActivityOutput):
    project = NamedProjectOutput(allow_null=True)

    class Meta(ActivityOutput.Meta):
        fields = [*ActivityOutput.Meta.fields, "project"]
        read_only_fields = fields


class AttentionListOutput(serializers.Serializer):
    count = serializers.IntegerField()
    results = AttentionOutput(many=True)


class PaceListOutput(serializers.Serializer):
    count = serializers.IntegerField()
    results = ProjectSummaryOutput(many=True)


class UpcomingListOutput(serializers.Serializer):
    count = serializers.IntegerField()
    results = UpcomingOutput(many=True)


class DashboardOutput(serializers.Serializer):
    totals = TotalsOutput()
    attention = AttentionListOutput(help_text="Os 20 primeiros, e quantos são ao todo.")
    pace = PaceListOutput()
    upcoming = UpcomingListOutput()
    completed = CompletedOutput()
    activity = serializers.SerializerMethodField()

    @extend_schema_field(RecentActivityOutput(many=True))
    def get_activity(self, dashboard: dict) -> list:
        logs: list[ActivityLog] = dashboard["activity"]
        context = self.context | {"people": previous_people(logs)}
        return RecentActivityOutput(logs, many=True, context=context).data
