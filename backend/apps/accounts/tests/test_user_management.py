from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from django.core.exceptions import PermissionDenied
from django.db import connection

from apps.accounts import services
from apps.accounts.models import User
from apps.activity.models import ActivityLog

NEW_USER = {"full_name": "Caio Demo", "email": "caio@demo.local", "role": "member"}


def data_of(user, **changes):
    return {"full_name": user.full_name, "email": user.email, "role": user.role} | changes


def actions_logged(user):
    logs = ActivityLog.objects.filter(target_user=user).order_by("pk")
    return [(log.action, log.changes) for log in logs]


ROUTES = [
    ("GET", "/users", None, 200, {"admin", "coordinator"}),
    ("POST", "/users", NEW_USER, 201, {"admin"}),
    ("PUT", "/users/{id}", data_of, 200, {"admin"}),
    ("POST", "/users/{id}/access-link", None, 201, {"admin"}),
    ("POST", "/users/{id}/deactivate", None, 200, {"admin"}),
    ("POST", "/users/{id}/reactivate", None, 200, {"admin"}),
]


@pytest.mark.django_db
@pytest.mark.parametrize(("method", "path", "body", "success", "allowed"), ROUTES)
@pytest.mark.parametrize("role", [*User.Role.values, None])
def test_permission_matrix(api, client_for, make_user, role, method, path, body, success, allowed):
    target = make_user(is_active="reactivate" not in path)
    client = client_for(make_user(role)) if role else api
    response = client.api(
        method, path.format(id=target.pk), body(target) if callable(body) else body
    )
    denied = 401 if role is None else 403
    assert response.status_code == (success if role in allowed else denied)


@pytest.mark.django_db
def test_invite_creates_a_pending_account_with_a_link(client_for, admin):
    response = client_for(admin).api("POST", "/users", NEW_USER | {"email": "Caio@Demo.local"})
    body = response.json()
    assert body["user"]["status"] == "invited"
    assert body["user"]["email"] == "caio@demo.local"
    assert body["link"]["path"].startswith("/definir-senha#")
    user = User.objects.get(pk=body["user"]["id"])
    assert actions_logged(user) == [("user.invited", {"role": [None, "member"]})]


@pytest.mark.django_db
def test_repeated_email_is_refused_on_the_field(client_for, admin):
    body = NEW_USER | {"email": "ADMIN@demo.local"}
    response = client_for(admin).api("POST", "/users", body)
    assert response.status_code == 400
    assert response.json()["fields"] == {"email": ["Já existe uma conta com este e-mail."]}


@pytest.mark.django_db
def test_update_logs_role_values_but_not_personal_data(client_for, admin, make_user):
    user = make_user()
    body = data_of(user, full_name="Nome Novo", email="novo@demo.local", role="coordinator")
    assert client_for(admin).api("PUT", f"/users/{user.pk}", body).status_code == 200
    assert actions_logged(user) == [
        ("user.updated", {"fields": ["full_name", "email"]}),
        ("user.role_changed", {"role": ["member", "coordinator"]}),
    ]


@pytest.mark.django_db
def test_saving_without_changes_leaves_no_history(client_for, admin, make_user):
    user = make_user()
    client_for(admin).api("PUT", f"/users/{user.pk}", data_of(user))
    assert actions_logged(user) == []


@pytest.mark.django_db
def test_deactivated_person_loses_access_on_the_next_request(client_for, admin, make_user):
    user = make_user()
    session = client_for(user)
    assert session.api("GET", "/auth/me").status_code == 200
    client_for(admin).api("POST", f"/users/{user.pk}/deactivate")
    assert session.api("GET", "/auth/me").status_code == 401


@pytest.mark.django_db
def test_role_change_applies_on_the_next_request(client_for, admin, make_user):
    coordinator = make_user(User.Role.COORDINATOR)
    session = client_for(coordinator)
    assert session.api("GET", "/users").status_code == 200
    client_for(admin).api("PUT", f"/users/{coordinator.pk}", data_of(coordinator, role="member"))
    assert session.api("GET", "/users").status_code == 403


@pytest.mark.django_db
def test_admin_cannot_demote_deactivate_or_reset_self_but_can_edit(client_for, admin):
    client = client_for(admin)
    own = f"/users/{admin.pk}"
    blocked = [
        client.api("PUT", own, data_of(admin, role="member")),
        client.api("POST", f"{own}/deactivate"),
        client.api("POST", f"{own}/access-link"),
    ]
    assert [(r.status_code, r.json()["code"]) for r in blocked] == [(409, "own_account")] * 3
    response = client.api("PUT", own, data_of(admin, full_name="Novo Nome"))
    assert response.status_code == 200
    assert response.json()["full_name"] == "Novo Nome"


@pytest.mark.django_db
def test_inactive_account_only_accepts_reactivation(client_for, admin, make_user):
    client = client_for(admin)
    user = make_user(is_active=False)
    listed = {u["id"]: u for u in client.api("GET", "/users").json()}
    assert listed[user.pk]["allowed_actions"] == ["reactivate"]
    response = client.api("POST", f"/users/{user.pk}/access-link")
    assert (response.status_code, response.json()["code"]) == (409, "status_changed")


@pytest.mark.django_db
def test_coordinator_sees_the_team_without_actions(client_for, make_user):
    make_user()
    users = client_for(make_user(User.Role.COORDINATOR)).api("GET", "/users").json()
    assert len(users) == 2
    assert all(user["allowed_actions"] == [] for user in users)


@pytest.mark.django_db
def test_unknown_user_is_404(client_for, admin):
    assert client_for(admin).api("POST", "/users/999999/deactivate").status_code == 404


@pytest.mark.django_db(transaction=True)
def test_two_admins_demoting_each_other_leave_one(make_user):
    """RN-35 sob concorrência: só um dos dois pedidos pode valer."""
    first, second = make_user(User.Role.ADMIN), make_user(User.Role.ADMIN)
    barrier = Barrier(2)

    def demote(actor, target):
        try:
            barrier.wait(timeout=5)
            services.update_user(
                actor=actor, user_id=target.pk, **data_of(target, role=User.Role.MEMBER)
            )
            return "ok"
        except PermissionDenied:
            return "negado"
        finally:
            connection.close()

    for _ in range(10):
        with ThreadPoolExecutor(2) as pool:
            results = [pool.submit(demote, first, second), pool.submit(demote, second, first)]
        assert sorted(r.result() for r in results) == ["negado", "ok"]
        assert User.objects.filter(role=User.Role.ADMIN).count() == 1
        User.objects.update(role=User.Role.ADMIN)
