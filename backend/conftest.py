import datetime
import json
from itertools import count

import pytest
from django.test import Client

from apps.accounts.models import User
from apps.activity.models import ActivityLog
from apps.projects.models import Category, Project

PASSWORD = "uma-senha-longa-de-teste"
_sequence = count(1)


@pytest.fixture
def password():
    return PASSWORD


@pytest.fixture
def make_user(db):
    def make(role=User.Role.MEMBER, *, password=PASSWORD, **kwargs):
        number = next(_sequence)
        kwargs.setdefault("email", f"pessoa{number}@demo.local")
        kwargs.setdefault("full_name", f"Pessoa {number} Demo")
        return User.objects.create_user(password=password, role=role, **kwargs)

    return make


@pytest.fixture
def admin(make_user):
    return make_user(User.Role.ADMIN, full_name="Admin Demo", email="admin@demo.local")


class ApiClient(Client):
    """Cliente que envia e recebe JSON."""

    def api(self, method, path, body=None, **headers):
        return self.generic(
            method,
            f"/api/v1{path}",
            data="" if body is None else json.dumps(body),
            content_type="application/json",
            headers=headers,
        )


@pytest.fixture
def api():
    return ApiClient()


@pytest.fixture
def client_for():
    def make(user):
        client = ApiClient()
        client.force_login(user, backend="django.contrib.auth.backends.ModelBackend")
        return client

    return make


@pytest.fixture
def coordinator(make_user):
    return make_user("coordinator", full_name="Clara Demo")


@pytest.fixture
def category(db):
    return Category.objects.create(name="Produto")


@pytest.fixture
def make_project(coordinator, make_user):
    """Projeto em qualquer status, já com o que o banco exige para ele."""

    def make(status=Project.Status.PLANNING, **values):
        defaults = {"name": "Projeto Demo", "objective": "Testar.", "created_by": coordinator}
        if status not in Project.WITHOUT_LEADER and status != Project.Status.CANCELLED:
            defaults["actual_start"] = datetime.date(2026, 1, 5)
            if "leader" not in values:
                defaults["leader"] = make_user(full_name="Lia Demo")
        if status == Project.Status.COMPLETED:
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
