from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.accounts.api.serializers import PersonOutput
from apps.accounts.models import User
from apps.activity.models import ActivityLog

from .. import policies
from ..models import Category, Project, ProjectLink


class CategoryOutput(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name", "is_active"]
        read_only_fields = fields


class CategoryInput(serializers.Serializer):
    name = serializers.CharField(max_length=60)


class CategoryUpdateInput(CategoryInput):
    is_active = serializers.BooleanField()


class ProjectFilters(serializers.Serializer):
    search = serializers.CharField(required=False, allow_blank=True, max_length=150)
    status = serializers.ChoiceField(Project.Status.choices, required=False)
    priority = serializers.ChoiceField(Project.Priority.choices, required=False)
    category = serializers.IntegerField(required=False)
    leader = serializers.IntegerField(required=False)
    late = serializers.BooleanField(required=False, default=False)
    mine = serializers.BooleanField(
        required=False, default=False, help_text="Só os que a pessoa conectada lidera ou colabora."
    )


class ProjectInput(serializers.Serializer):
    name = serializers.CharField(max_length=150)
    objective = serializers.CharField(max_length=2000)
    problem = serializers.CharField(max_length=2000, allow_blank=True)
    description = serializers.CharField(max_length=5000, allow_blank=True)
    notes = serializers.CharField(max_length=5000, allow_blank=True)
    category = serializers.PrimaryKeyRelatedField(queryset=Category.objects.all(), allow_null=True)
    priority = serializers.ChoiceField(Project.Priority.choices)
    planned_start = serializers.DateField(allow_null=True)
    planned_end = serializers.DateField(allow_null=True)


class ProjectUpdateInput(ProjectInput):
    version = serializers.IntegerField(help_text="A versão lida antes de editar.")


class ReasonInput(serializers.Serializer):
    reason = serializers.CharField(max_length=1000)


class LeaderInput(serializers.Serializer):
    leader_id = serializers.IntegerField()


class ReopenInput(LeaderInput, ReasonInput):
    pass


class MemberInput(serializers.Serializer):
    user_id = serializers.IntegerField()


class ProjectLinkInput(serializers.Serializer):
    title = serializers.CharField(max_length=120)
    url = serializers.CharField(max_length=2000)


class ProjectLinkOutput(serializers.ModelSerializer):
    class Meta:
        model = ProjectLink
        fields = ["id", "title", "url"]
        read_only_fields = fields


class ProgressOutput(serializers.Serializer):
    done = serializers.IntegerField()
    total = serializers.IntegerField()
    percent = serializers.IntegerField(
        allow_null=True, help_text="Arredondado para baixo. Nulo quando não há tarefas."
    )
    elapsed_percent = serializers.IntegerField(
        allow_null=True, help_text="Quanto do prazo já passou. Só em projetos em curso com prazo."
    )


class ProjectSummaryOutput(serializers.ModelSerializer):
    leader = PersonOutput(allow_null=True)
    category = CategoryOutput(allow_null=True)
    days_late = serializers.IntegerField()
    progress = serializers.SerializerMethodField()
    allowed_actions = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = [
            "id",
            "name",
            "objective",
            "status",
            "priority",
            "category",
            "leader",
            "planned_end",
            "days_late",
            "progress",
            "allowed_actions",
        ]
        read_only_fields = fields

    @extend_schema_field(
        serializers.ListField(child=serializers.ChoiceField(policies.ProjectAction.choices))
    )
    def get_allowed_actions(self, project: Project) -> list[str]:
        return policies.project_actions(self.context["request"].user, project)

    @extend_schema_field(ProgressOutput)
    def get_progress(self, project: Project) -> dict:
        done, total = project.tasks_done, project.tasks_total
        return {
            "done": done,
            "total": total,
            "percent": done * 100 // total if total else None,
            "elapsed_percent": project.elapsed_percent,
        }


class TitledOutput(serializers.Serializer):
    """O bastante para citar e abrir uma ideia ou uma tarefa."""

    id = serializers.IntegerField()
    title = serializers.CharField()


class ProjectOutput(ProjectSummaryOutput):
    members = serializers.SerializerMethodField()
    source_idea = TitledOutput(allow_null=True)
    links = ProjectLinkOutput(many=True)

    class Meta:
        model = Project
        fields = [
            *ProjectSummaryOutput.Meta.fields,
            "problem",
            "description",
            "notes",
            "status_reason",
            "status_changed_at",
            "planned_start",
            "baseline_end",
            "actual_start",
            "actual_end",
            "members",
            "links",
            "source_idea",
            "version",
        ]
        read_only_fields = fields

    @extend_schema_field(PersonOutput(many=True))
    def get_members(self, project: Project) -> list:
        return PersonOutput([member.user for member in project.members.all()], many=True).data


class LedProjectOutput(serializers.ModelSerializer):
    class Meta:
        model = Project
        fields = ["id", "name", "status"]
        read_only_fields = fields


class OpenWorkOutput(serializers.Serializer):
    projects = LedProjectOutput(many=True)
    open_tasks = serializers.IntegerField()


def previous_person_id(log: ActivityLog) -> int | None:
    """Quem era o líder ou o responsável antes da mudança."""
    return (log.changes.get("leader") or log.changes.get("assignee") or [None])[0]


def previous_people(logs: list[ActivityLog]) -> dict[int, User]:
    """O histórico guarda só o código da pessoa anterior, para não reter nomes (LGPD)."""
    return User.objects.in_bulk({previous_person_id(log) for log in logs} - {None})


class ActivityOutput(serializers.ModelSerializer):
    actor = PersonOutput(allow_null=True)
    target_user = PersonOutput(allow_null=True)
    previous_person = serializers.SerializerMethodField()
    task = TitledOutput(allow_null=True)
    idea = TitledOutput(allow_null=True)
    changes = serializers.DictField(help_text="Campo → [valor anterior, valor novo].")

    class Meta:
        model = ActivityLog
        fields = [
            "id",
            "action",
            "actor",
            "target_user",
            "previous_person",
            "task",
            "idea",
            "changes",
            "created_at",
        ]
        read_only_fields = fields

    @extend_schema_field(PersonOutput(allow_null=True))
    def get_previous_person(self, log: ActivityLog) -> dict | None:
        person = self.context["people"].get(previous_person_id(log))
        return PersonOutput(person).data if person else None
