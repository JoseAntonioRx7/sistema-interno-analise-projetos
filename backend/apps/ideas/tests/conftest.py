import pytest
from django.utils import timezone

from apps.ideas.models import Idea

Status = Idea.Status


@pytest.fixture
def make_idea(coordinator, make_user):
    """Ideia em qualquer status, já com o que o banco exige para ele."""

    def make(status=Status.NEW, **values):
        defaults = {"title": "Ideia Demo", "description": "Descrição.", "problem": "Problema."}
        if "author" not in values:
            defaults["author"] = make_user(full_name="Autora Demo")
        if status in (Status.APPROVED, Status.REJECTED, Status.CONVERTED):
            defaults |= {"evaluated_by": coordinator, "evaluated_at": timezone.now()}
        if status in (Status.APPROVED, Status.CONVERTED):
            defaults["potential"] = Idea.Potential.HIGH
        if status == Status.REJECTED:
            defaults["decision_reason"] = "Motivo anterior."
        return Idea.objects.create(status=status, **(defaults | values))

    return make


@pytest.fixture
def form():
    """Corpo de criação, ou de edição quando recebe a ideia."""

    def make(idea=None, **changes):
        base = {
            "title": "Ideia Demo",
            "description": "Descrição.",
            "problem": "Problema.",
            "proposed_solution": "",
            "expected_benefits": "",
            "category": None,
        }
        if idea:
            base = {name: getattr(idea, name) for name in base} | {"version": idea.version}
        return base | changes

    return make


@pytest.fixture
def project_form():
    """O formulário de conversão, como a tela o envia."""

    def make(idea, **changes):
        return {
            "name": idea.title,
            "objective": "Reduzir remarcações.",
            "problem": idea.problem,
            "description": idea.description,
            "notes": "",
            "category": None,
            "priority": "medium",
            "planned_start": None,
            "planned_end": None,
            "version": idea.version,
        } | changes

    return make
