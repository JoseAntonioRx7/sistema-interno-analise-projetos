from datetime import timedelta

import pytest
from axes.models import AccessAttempt
from django.db.models import F

from conftest import ApiClient

pytestmark = pytest.mark.django_db


def login(client, email, password, **headers):
    return client.api("POST", "/auth/login", {"email": email, "password": password}, **headers)


def fail(client, email, times):
    return [login(client, email, "errada").status_code for _ in range(times)]


def test_login_opens_a_session_and_ignores_email_case(api, admin, password):
    response = login(api, " ADMIN@demo.local ", password)
    assert response.status_code == 200
    assert response.json() == {
        "id": admin.pk,
        "full_name": "Admin Demo",
        "email": "admin@demo.local",
        "role": "admin",
        "permissions": [
            "team.view",
            "users.manage",
            "projects.create",
            "categories.manage",
            "tasks.work",
            "ideas.evaluate",
        ],
    }
    assert api.cookies["sessionid"]["httponly"]
    assert api.api("GET", "/auth/me").status_code == 200


def test_wrong_password_unknown_email_inactive_and_invited_look_the_same(api, make_user, password):
    known = make_user().email
    inactive = make_user(is_active=False).email
    invited = make_user(password=None).email
    responses = [
        login(api, known, "errada"),
        login(api, "ninguem@demo.local", password),
        login(api, inactive, password),
        login(api, invited, password),
    ]
    assert {r.status_code for r in responses} == {400}
    assert len({r.content for r in responses}) == 1


def test_five_failures_lock_even_the_right_password(api, admin, password):
    assert fail(api, admin.email, 5) == [400, 400, 400, 400, 429]
    response = login(api, admin.email, password)
    assert response.status_code == 429
    assert response.json()["code"] == "too_many_attempts"


def test_changing_case_or_browser_does_not_escape_the_lock(api, admin, password):
    fail(api, admin.email, 5)
    other = {"User-Agent": "outro navegador"}
    assert login(ApiClient(), "Admin@Demo.local", password, **other).status_code == 429


def test_unknown_email_is_locked_too(api):
    assert fail(api, "ninguem@demo.local", 5)[-1] == 429


def test_lock_does_not_reach_other_people(api, admin, make_user, password):
    fail(api, admin.email, 5)
    assert login(api, make_user().email, password).status_code == 200


def test_lock_ends_after_15_minutes_even_if_someone_insists(api, admin, password):
    fail(api, admin.email, 5)
    AccessAttempt.objects.update(attempt_time=F("attempt_time") - timedelta(minutes=14))
    assert login(api, admin.email, password).status_code == 429
    AccessAttempt.objects.update(attempt_time=F("attempt_time") - timedelta(minutes=1, seconds=1))
    assert login(api, admin.email, password).status_code == 200


def test_success_clears_previous_failures(api, admin, password):
    fail(api, admin.email, 4)
    assert login(api, admin.email, password).status_code == 200
    assert fail(api, admin.email, 4) == [400] * 4


def test_password_is_not_stored_with_failed_attempts(api, admin):
    login(api, admin.email, "tentativa-secreta")
    attempt = AccessAttempt.objects.values().get()
    assert attempt["username"] == admin.email
    assert "tentativa-secreta" not in str(attempt)


def test_logout_ends_the_session(client_for, admin):
    client = client_for(admin)
    assert client.api("POST", "/auth/logout").status_code == 204
    assert client.api("GET", "/auth/me").status_code == 401


@pytest.mark.parametrize("path", ["/auth/login", "/auth/check-link", "/auth/set-password"])
def test_public_forms_require_csrf(path):
    response = ApiClient(enforce_csrf_checks=True).api("POST", path, {})
    assert response.status_code == 403
    assert response.json()["code"] == "csrf_failed"


def test_first_request_delivers_the_csrf_cookie_used_by_login(admin, password):
    client = ApiClient(enforce_csrf_checks=True)
    assert client.api("GET", "/auth/me").status_code == 401
    token = client.cookies["csrftoken"].value
    assert login(client, admin.email, password, **{"X-CSRFToken": token}).status_code == 200


def test_authenticated_changes_require_csrf(admin):
    client = ApiClient(enforce_csrf_checks=True)
    client.force_login(admin, backend="django.contrib.auth.backends.ModelBackend")
    assert client.api("POST", "/auth/logout").status_code == 403
