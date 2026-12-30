from unittest.mock import patch

import pytest
from django.db import OperationalError

from apps.core.logs import RequestIDFilter


@pytest.mark.django_db
def test_health_is_public_and_reports_database(client):
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {"database": "ok"}


def test_health_returns_503_without_database(client):
    with patch("apps.core.views.connection.cursor", side_effect=OperationalError("fora do ar")):
        response = client.get("/api/v1/health")
    assert response.status_code == 503
    assert response.json() == {"database": "unavailable"}


def test_each_request_gets_its_own_id_and_ignores_the_client_value(client):
    with patch("apps.core.views.connection.cursor"):
        first = client.get("/api/v1/health", headers={"X-Request-ID": "forjado"})
        second = client.get("/api/v1/health")
    assert len(first["X-Request-ID"]) == 32
    assert first["X-Request-ID"] != second["X-Request-ID"]


def test_error_logs_carry_the_id_sent_to_the_client(client, caplog):
    caplog.handler.addFilter(RequestIDFilter())
    with patch("apps.core.views.connection.cursor", side_effect=OperationalError("fora do ar")):
        response = client.get("/api/v1/health")
    logged = {record.name: record.request_id for record in caplog.records}
    assert logged == {
        "apps.core.views": response["X-Request-ID"],
        "django.request": response["X-Request-ID"],
    }
