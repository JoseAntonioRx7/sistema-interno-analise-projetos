from django.db.models import Count, F, Prefetch, Q, QuerySet

from apps.accounts.models import User
from apps.accounts.selectors import people_for_work
from apps.activity.models import ActivityLog
from apps.comments.models import Comment
from apps.projects.models import Project, ProjectMember

from . import policies
from .models import Task


def _summaries() -> QuerySet[Task]:
    return Task.objects.select_related("project", "assignee").annotate(
        comment_count=Count("comments", filter=Q(comments__deleted_at=None))
    )


def project_tasks(project: Project) -> QuerySet[Task]:
    """Abertas pelo prazo mais próximo; depois as concluídas, da mais recente à mais antiga."""
    return (
        _summaries()
        .filter(project=project)
        .order_by(
            F("completed_at").desc(nulls_first=True), F("due_date").asc(nulls_last=True), "pk"
        )
    )


def my_tasks(user: User) -> QuerySet[Task]:
    """Tarefas abertas da pessoa em projetos não encerrados, por prazo."""
    return (
        _summaries()
        .filter(assignee=user)
        .exclude(status=Task.Status.DONE)
        .exclude(project__status__in=Project.CLOSED)
        .order_by(F("due_date").asc(nulls_last=True), "pk")
    )


def task_detail() -> QuerySet[Task]:
    comments = Comment.objects.select_related("author")
    return (
        _summaries().select_related("created_by").prefetch_related(Prefetch("comments", comments))
    )


def task_history(task: Task) -> QuerySet[ActivityLog]:
    return ActivityLog.objects.filter(task=task).select_related("actor", "target_user", "task")


def memberships(user: User) -> set[int]:
    """Projetos em que a pessoa colabora. Uma consulta serve para a lista inteira."""
    return set(ProjectMember.objects.filter(user=user).values_list("project_id", flat=True))


def participants(project: Project) -> QuerySet[User]:
    """Quem pode ser responsável por tarefas do projeto (RN-13, RN-20)."""
    members = ProjectMember.objects.filter(project=project).values("user")
    return people_for_work().filter(Q(pk=project.leader_id) | Q(pk__in=members))


def assignable(actor: User, project: Project) -> QuerySet[User]:
    """Quem esta pessoa pode escolher: toda a equipe do projeto ou só ela mesma."""
    people = participants(project)
    return people if policies.manages(actor, project) else people.filter(pk=actor.pk)
