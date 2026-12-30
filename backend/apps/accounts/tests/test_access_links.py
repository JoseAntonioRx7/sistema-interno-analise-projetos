from datetime import datetime, timedelta
from unittest.mock import patch

import pytest

from apps.accounts import services
from apps.accounts.links import AccessLinkGenerator
from apps.activity.models import ActivityLog
from conftest import ApiClient

pytestmark = pytest.mark.django_db

NEW_PASSWORD = "outra-senha-bem-longa"


def key_of(link):
    return link.path.split("#")[1]


def use(key, password=NEW_PASSWORD):
    return ApiClient().api("POST", "/auth/set-password", {"key": key, "password": password})


def check(key):
    return ApiClient().api("POST", "/auth/check-link", {"key": key})


@pytest.fixture
def invited(admin):
    return services.invite_user(
        actor=admin, full_name="Bia Demo", email="bia@demo.local", role="member"
    )


def test_invited_person_sets_the_password_and_enters(api, invited):
    user, link = invited
    assert check(key_of(link)).json() == {"full_name": "Bia Demo", "email": "bia@demo.local"}
    body = {"key": key_of(link), "password": NEW_PASSWORD}
    assert api.api("POST", "/auth/set-password", body).status_code == 200
    assert api.api("GET", "/auth/me").json()["email"] == "bia@demo.local"
    user.refresh_from_db()
    assert user.status == "active"
    assert ActivityLog.objects.filter(action="user.password_set", target_user=user).exists()


def test_link_works_only_once(invited):
    key = key_of(invited[1])
    assert use(key).status_code == 200
    response = use(key, "terceira-senha-longa")
    assert response.status_code == 400
    assert response.json()["code"] == "invalid_link"


def test_new_link_cancels_the_previous_one(admin, invited):
    user, old = invited
    new = services.create_access_link(actor=admin, user_id=user.pk)
    assert check(key_of(old)).status_code == 400
    assert check(key_of(new)).status_code == 200


def test_link_expires_after_three_days(invited):
    key = key_of(invited[1])
    for elapsed, status in [
        (timedelta(days=3, minutes=-1), 200),
        (timedelta(days=3, minutes=1), 400),
    ]:
        with patch.object(AccessLinkGenerator, "_now", return_value=datetime.now() + elapsed):
            assert check(key).status_code == status


def test_link_dies_with_deactivation_and_stays_dead_after_reactivation(admin, invited):
    user, link = invited
    services.deactivate_user(actor=admin, user_id=user.pk)
    assert check(key_of(link)).status_code == 400
    services.reactivate_user(actor=admin, user_id=user.pk)
    assert check(key_of(link)).status_code == 400


def test_reset_keeps_the_current_password_until_used_then_ends_sessions(
    admin, make_user, client_for, password
):
    user = make_user()
    session = client_for(user)
    link = services.create_access_link(actor=admin, user_id=user.pk)
    user.refresh_from_db()
    assert user.check_password(password)
    assert session.api("GET", "/auth/me").status_code == 200

    assert use(key_of(link)).status_code == 200
    assert session.api("GET", "/auth/me").status_code == 401


def test_reset_releases_a_locked_login(api, admin, make_user):
    user = make_user()
    for _ in range(5):
        api.api("POST", "/auth/login", {"email": user.email, "password": "errada"})
    use(key_of(services.create_access_link(actor=admin, user_id=user.pk)))
    body = {"email": user.email, "password": NEW_PASSWORD}
    assert api.api("POST", "/auth/login", body).status_code == 200


@pytest.mark.parametrize("weak", ["curta", "12345678901234", "1q2w3e4r5t6y", "bia@demo.local"])
def test_weak_password_is_refused_and_the_link_survives(invited, weak):
    key = key_of(invited[1])
    response = use(key, weak)
    assert response.status_code == 400
    assert list(response.json()["fields"]) == ["password"]
    assert check(key).status_code == 200


@pytest.mark.parametrize(
    "key", ["x", "1", "1.", ".abc", "1.abc", "99999.a-b", "²." + "a", "9" * 99]
)
def test_malformed_key_is_just_an_invalid_link(admin, key):
    assert check(key).json()["code"] == "invalid_link"


def test_change_password_keeps_this_session_and_ends_the_others(client_for, make_user, password):
    user = make_user()
    here, elsewhere = client_for(user), client_for(user)
    body = {"current_password": password, "password": NEW_PASSWORD}
    assert here.api("POST", "/auth/change-password", body).status_code == 204
    assert here.api("GET", "/auth/me").status_code == 200
    assert elsewhere.api("GET", "/auth/me").status_code == 401


def test_change_password_requires_the_current_one(client_for, make_user):
    body = {"current_password": "errada", "password": NEW_PASSWORD}
    response = client_for(make_user()).api("POST", "/auth/change-password", body)
    assert response.status_code == 400
    assert "current_password" in response.json()["fields"]
