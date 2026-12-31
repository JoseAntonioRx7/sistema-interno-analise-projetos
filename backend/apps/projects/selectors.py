from django.db.models import Case, Count, F, IntegerField, Q, QuerySet, Value, When
from django.utils import timezone

from apps.accounts.models import User
from apps.activity.models import ActivityLog

from .models import Project, ProjectMember


def with_progress(projects: QuerySet[Project]) -> QuerySet[Project]:
    """Acrescenta `tasks_total` e `tasks_done`. O progresso nunca é gravado."""
    active = Q(tasks__deleted_at=None)
    return projects.annotate(
        tasks_total=Count("tasks", filter=active),
        tasks_done=Count("tasks", filter=active & Q(tasks__status="done")),
    )


def list_projects(
    *,
    viewer: User,
    search: str = "",
    status: str = "",
    priority: str = "",
    category: int | None = None,
    leader: int | None = None,
    late: bool = False,
    mine: bool = False,
) -> QuerySet[Project]:
    """Abertos antes dos encerrados; dentro de cada grupo, o prazo mais próximo primeiro."""
    projects = with_progress(Project.objects.select_related("leader", "category"))
    if search:
        projects = projects.filter(
            Q(name__unaccent__icontains=search) | Q(leader__full_name__unaccent__icontains=search)
        )
    if status:
        projects = projects.filter(status=status)
    if priority:
        projects = projects.filter(priority=priority)
    if category:
        projects = projects.filter(category=category)
    if leader:
        projects = projects.filter(leader=leader)
    if late:
        projects = projects.filter(planned_end__lt=timezone.localdate()).exclude(
            status__in=Project.CLOSED
        )
    if mine:
        member_of = ProjectMember.objects.filter(user=viewer).values("project")
        projects = projects.filter(Q(leader=viewer) | Q(pk__in=member_of))

    closed = Case(
        When(status__in=Project.CLOSED, then=Value(1)),
        default=Value(0),
        output_field=IntegerField(),
    )
    return projects.order_by(closed, F("planned_end").asc(nulls_last=True), "name", "pk")


def project_detail() -> QuerySet[Project]:
    projects = Project.objects.select_related("leader", "category", "created_by", "source_idea")
    return with_progress(projects).prefetch_related("members__user", "links")


def project_history(project: Project) -> QuerySet[ActivityLog]:
    return ActivityLog.objects.filter(project=project).select_related(
        "actor", "target_user", "task", "idea"
    )


def led_projects(user_id: int) -> QuerySet[Project]:
    """Projetos em curso de um líder: os que precisam de destino se ele sair (RN-34)."""
    return Project.objects.filter(leader=user_id, status__in=Project.RUNNING).order_by("pk")
