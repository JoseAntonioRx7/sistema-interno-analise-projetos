import json
import logging

import pytest
from django.core.exceptions import PermissionDenied
from django.urls import include, path
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.core.errors import exception_handler
from apps.core.logs import JSONFormatter


class PrivateView(APIView):
    def get(self, request):
        raise AssertionError("não deveria chegar aqui sem login")


class FailingView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, kind):
        if kind == "invalid":
            raise serializers.ValidationError({"name": ["Obrigatório."]})
        if kind == "invalid-list":
            raise serializers.ValidationError("Datas incoerentes.")
        if kind == "denied":
            raise PermissionDenied
        raise RuntimeError("segredo interno")


urlpatterns = [
    path("private", PrivateView.as_view()),
    path("fail/<str:kind>", FailingView.as_view()),
    path("", include("config.urls")),
]
handler404 = "apps.core.errors.not_found"
handler500 = "apps.core.errors.server_error"

pytestmark = pytest.mark.urls(__name__)


def test_routes_require_login_by_default(client):
    response = client.get("/private")
    assert response.status_code == 401
    assert response.json()["code"] == "not_authenticated"


@pytest.mark.parametrize(
    ("kind", "status", "code", "fields"),
    [
        ("invalid", 400, "invalid", {"name": ["Obrigatório."]}),
        ("invalid-list", 400, "invalid", {"non_field_errors": ["Datas incoerentes."]}),
        ("denied", 403, "permission_denied", {}),
    ],
)
def test_errors_share_one_format(client, kind, status, code, fields):
    response = client.get(f"/fail/{kind}")
    body = response.json()
    assert response.status_code == status
    assert set(body) == {"code", "message", "fields"}
    assert (body["code"], body["fields"]) == (code, fields)


def test_unknown_route_returns_json(client):
    response = client.get("/nao-existe")
    assert response.status_code == 404
    assert response.json()["code"] == "not_found"


def test_unexpected_error_hides_details(client):
    client.raise_request_exception = False
    response = client.get("/fail/crash")
    assert response.status_code == 500
    assert response.json()["code"] == "server_error"
    assert "segredo" not in response.content.decode()


def test_json_log_is_one_parseable_line():
    record = logging.LogRecord("app", logging.INFO, "", 0, "ação\nde %s", ("teste",), None)
    line = JSONFormatter().format(record)
    assert "\n" not in line
    assert json.loads(line)["message"] == "ação\nde teste"


def test_a_record_deleted_during_the_wait_for_a_lock_is_not_found():
    response = exception_handler(User.DoesNotExist(), {})
    assert (response.status_code, response.data["code"]) == (404, "not_found")
