import pytest

from apps.projects.models import Project, ProjectMember
from apps.tasks.models import Task


@pytest.fixture
def join():
    """Torna a pessoa colaboradora do projeto."""

    def add(project, *people):
        for person in people:
            ProjectMember.objects.create(project=project, user=person, added_by=project.created_by)

    return add


@pytest.fixture
def make_task(make_project):
    def make(project=None, **values):
        project = project or make_project(Project.Status.IN_PROGRESS)
        values = {"title": "Tarefa Demo", "created_by": project.created_by} | values
        return Task.objects.create(project=project, **values)

    return make


@pytest.fixture
def form():
    """Corpo de criação, ou de edição quando recebe a tarefa."""

    def make(task=None, **changes):
        base = {
            "title": "Tarefa Demo",
            "description": "",
            "priority": "medium",
            "assignee_id": None,
            "start_date": None,
            "due_date": None,
        }
        if task:
            base = {name: getattr(task, name) for name in base} | {"version": task.version}
        return base | changes

    return make
