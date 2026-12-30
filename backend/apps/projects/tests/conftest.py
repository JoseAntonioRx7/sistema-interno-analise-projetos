import datetime

import pytest

from apps.activity.models import ActivityLog
from apps.projects.models import Category, Project

Status = Project.Status


@pytest.fixture
def coordinator(make_user):
    return make_user("coordinator", full_name="Clara Demo")


@pytest.fixture
def category(db):
    return Category.objects.create(name="Produto")


@pytest.fixture
def make_project(coordinator, make_user):
    """Projeto em qualquer status, já com o que o banco exige para ele."""

    def make(status=Status.PLANNING, **values):
        defaults = {"name": "Projeto Demo", "objective": "Testar.", "created_by": coordinator}
        if status not in Project.WITHOUT_LEADER and status != Status.CANCELLED:
            defaults["actual_start"] = datetime.date(2026, 1, 5)
            if "leader" not in values:
                defaults["leader"] = make_user(full_name="Lia Demo")
        if status == Status.COMPLETED:
            defaults["actual_end"] = datetime.date(2026, 2, 5)
        if status in Project.NEEDS_REASON:
            defaults["status_reason"] = "Motivo anterior."
        return Project.objects.create(status=status, **(defaults | values))

    return make


@pytest.fixture
def history():
    def read(project):
        logs = ActivityLog.objects.filter(project=project).order_by("pk")
        return [(log.action, log.actor.full_name, log.changes) for log in logs]

    return read


def form_of(project, **changes):
    fields = ["name", "objective", "problem", "description", "notes", "priority"]
    return (
        {name: getattr(project, name) for name in fields}
        | {
            "category": project.category_id,
            "planned_start": project.planned_start and project.planned_start.isoformat(),
            "planned_end": project.planned_end and project.planned_end.isoformat(),
            "version": project.version,
        }
        | changes
    )
