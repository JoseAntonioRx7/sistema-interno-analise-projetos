import json
from itertools import count

import pytest
from django.test import Client

from apps.accounts.models import User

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
