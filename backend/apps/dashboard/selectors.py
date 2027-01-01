"""Indicadores de docs/02-regras-de-negocio.md, seção 7. Nada aqui grava no banco."""

from collections import Counter
from datetime import date, timedelta
from itertools import chain

from django.db import models
from django.db.models import Count, F, Q, QuerySet
from django.utils import timezone

from apps.activity.models import ActivityLog
from apps.projects.models import Project
from apps.projects.selectors import with_progress
from apps.tasks.models import Task

Status = Project.Status

SOON = 7  # dias até o prazo ser considerado próximo (RN-18)
RECENT_ACTIVITY = 6
LISTED = 20  # itens por lista; o total vai junto, e os filtros mostram os demais


class AttentionReason(models.TextChoices):
    """Da mais urgente à menos urgente. Um projeto pode ter várias."""

    LATE = "late", "Prazo vencido"
    BLOCKED = "blocked", "Bloqueado"
    UNCLAIMED = "unclaimed", "Prioridade crítica sem líder"
    DUE_SOON = "due_soon", "Prazo próximo"


def dashboard(*, days: int, **filters) -> dict:
    """`filters` escolhe os projetos, e tudo na tela diz respeito só a eles."""
    filters = {name: value for name, value in filters.items() if value}
    projects = Project.objects.filter(**filters)
    today = timezone.localdate()
    # Totais, atenção e ritmo saem da mesma leitura: não há como um contradizer o outro.
    opened = list(
        with_progress(projects.exclude(status__in=Project.CLOSED))
        .select_related("leader", "category")
        .order_by(F("planned_end").asc(nulls_last=True), "name", "pk")
    )
    open_tasks = Task.objects.open().filter(project__in=opened)
    return {
        "totals": _totals(opened, open_tasks, today),
        "attention": _first(_attention(opened)),
        "pace": _first([project for project in opened if project.status in Project.RUNNING]),
        "upcoming": _first(_upcoming(opened, open_tasks, today)),
        "completed": _completed(projects, since=today - timedelta(days=days - 1)),
        "activity": _recent_activity(projects if filters else None),
    }


def _first(items: list) -> dict:
    return {"count": len(items), "results": items[:LISTED]}


def _totals(opened: list[Project], open_tasks: QuerySet[Task], today: date) -> dict:
    by_status = Counter(project.status for project in opened)
    return {
        "in_progress": by_status[Status.IN_PROGRESS],
        "available": by_status[Status.AVAILABLE],
        "on_hold": by_status[Status.ON_HOLD],
        "blocked": by_status[Status.BLOCKED],
        "late": sum(project.days_late > 0 for project in opened),
        **open_tasks.aggregate(
            open_tasks=Count("pk"), late_tasks=Count("pk", filter=Q(due_date__lt=today))
        ),
    }


def attention_reasons(project: Project) -> list[AttentionReason]:
    checks = {
        AttentionReason.LATE: project.days_late > 0,
        AttentionReason.BLOCKED: project.status == Status.BLOCKED,
        AttentionReason.UNCLAIMED: (
            project.status == Status.AVAILABLE and project.priority == Project.Priority.CRITICAL
        ),
        AttentionReason.DUE_SOON: project.days_left is not None and 0 <= project.days_left <= SOON,
    }
    return [reason for reason, applies in checks.items() if applies]


def _attention(opened: list[Project]) -> list[Project]:
    """Ordena pelo motivo mais urgente e mantém, dentro dele, o prazo mais próximo primeiro."""
    for project in opened:
        project.reasons = attention_reasons(project)
    urgency = list(AttentionReason)
    return sorted(
        (project for project in opened if project.reasons),
        key=lambda project: urgency.index(project.reasons[0]),
    )


def _upcoming(opened: list[Project], open_tasks: QuerySet[Task], today: date) -> list[dict]:
    """Projetos e tarefas que vencem de hoje até sete dias."""
    tasks = open_tasks.filter(due_date__range=(today, today + timedelta(days=SOON)))
    deadlines = chain(
        (
            {"due_date": task.due_date, "project": task.project, "task": task}
            for task in tasks.select_related("project", "assignee").order_by("due_date", "pk")
        ),
        (
            {"due_date": project.planned_end, "project": project, "task": None}
            for project in opened
            if AttentionReason.DUE_SOON in attention_reasons(project)
        ),
    )
    return [
        deadline | {"days_left": (deadline["due_date"] - today).days}
        for deadline in sorted(deadlines, key=lambda deadline: deadline["due_date"])
    ]


def _completed(projects: QuerySet[Project], *, since: date) -> dict:
    """O que terminou de `since` até hoje. A pontualidade usa o prazo original (RN-17)."""
    with_deadline = Q(baseline_end__isnull=False)
    return {
        **projects.filter(actual_end__gte=since).aggregate(
            projects=Count("pk"),
            with_deadline=Count("pk", filter=with_deadline),
            on_time=Count("pk", filter=Q(actual_end__lte=F("baseline_end"))),
        ),
        "tasks": Task.objects.filter(project__in=projects, completed_at__date__gte=since).count(),
    }


def _recent_activity(projects: QuerySet[Project] | None) -> list[ActivityLog]:
    """Sem contas nem categorias, que são administrativas, e sem o que já foi excluído (RN-12)."""
    logs = ActivityLog.objects.filter(
        project__deleted_at=None, task__deleted_at=None, idea__deleted_at=None
    )
    if projects is None:
        logs = logs.exclude(project=None, idea=None)
    else:
        logs = logs.filter(project__in=projects)
    return list(
        logs.select_related("actor", "target_user", "project", "task", "idea")[:RECENT_ACTIVITY]
    )
