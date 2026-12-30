import datetime
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from django.db import connection
from django.utils import timezone

from apps.accounts.models import User
from apps.projects.models import Project, ProjectMember

Status = Project.Status

# Escrita à mão a partir do diagrama de docs/02, para conferir o código e não repeti-lo.
VALID = {
    ("publish", "planning"): "available",
    ("withdraw", "available"): "planning",
    ("start", "planning"): "in_progress",
    ("claim", "available"): "in_progress",
    ("assign-leader", "available"): "in_progress",
    ("assign-leader", "in_progress"): "in_progress",
    ("assign-leader", "on_hold"): "on_hold",
    ("assign-leader", "blocked"): "blocked",
    ("release", "in_progress"): "available",
    ("release", "on_hold"): "available",
    ("release", "blocked"): "available",
    ("hold", "in_progress"): "on_hold",
    ("block", "in_progress"): "blocked",
    ("resume", "on_hold"): "in_progress",
    ("resume", "blocked"): "in_progress",
    ("complete", "in_progress"): "completed",
    ("reopen", "completed"): "in_progress",
    ("cancel", "planning"): "cancelled",
    ("cancel", "available"): "cancelled",
    ("cancel", "in_progress"): "cancelled",
    ("cancel", "on_hold"): "cancelled",
    ("cancel", "blocked"): "cancelled",
    ("reactivate", "cancelled"): "planning",
}
LOGGED = {
    "publish": "project.published",
    "withdraw": "project.withdrawn",
    "start": "project.started",
    "claim": "project.claimed",
    "assign-leader": "project.assigned",
    "release": "project.released",
    "hold": "project.held",
    "block": "project.blocked",
    "resume": "project.resumed",
    "complete": "project.completed",
    "reopen": "project.reopened",
    "cancel": "project.cancelled",
    "reactivate": "project.reactivated",
}


def run(client, project, action, **body):
    return client.api("POST", f"/projects/{project.pk}/{action}", body)


@pytest.mark.django_db
@pytest.mark.parametrize("status", Status.values)
@pytest.mark.parametrize("action", LOGGED)
def test_every_transition(
    client_for, coordinator, make_user, make_project, history, action, status
):
    project = make_project(status)
    old_leader = project.leader_id
    leader = make_user()
    body = {"leader_id": leader.pk, "reason": "Porque sim."}
    response = run(client_for(coordinator), project, action, **body)
    project.refresh_from_db()

    target = VALID.get((action, status))
    if target is None:
        assert response.status_code == 409
        assert response.json()["code"] in {"invalid_transition", "project_already_claimed"}
        assert project.status == status
        assert history(project) == []
        return

    assert response.status_code == 200, response.json()
    assert response.json()["status"] == project.status == target
    changes, log = {"status": [status, target]}, LOGGED[action]
    if action in {"release", "hold", "block", "cancel", "reopen", "reactivate"}:
        changes["reason"] = "Porque sim."
    if action == "reopen":
        changes["leader"] = [old_leader, leader.pk]
    if action == "assign-leader" and status == target:
        changes, log = {"leader": [old_leader, leader.pk]}, "project.leader_changed"
    assert history(project) == [(log, "Clara Demo", changes)]


@pytest.mark.django_db
@pytest.mark.parametrize("action", ["hold", "block", "cancel"])
def test_stopping_requires_and_keeps_a_reason(client_for, coordinator, make_project, action):
    project = make_project(Status.IN_PROGRESS)
    client = client_for(coordinator)
    refused = run(client, project, action, reason="   ")
    assert refused.status_code == 400
    assert "reason" in refused.json()["fields"]

    body = run(client, project, action, reason="Sem certificado.").json()
    assert body["status_reason"] == "Sem certificado."


@pytest.mark.django_db
def test_resuming_clears_the_reason(client_for, coordinator, make_project):
    project = make_project(Status.BLOCKED)
    assert run(client_for(coordinator), project, "resume").json()["status_reason"] == ""


@pytest.mark.django_db
def test_starting_sets_leader_dates_and_baseline(client_for, coordinator, make_user, make_project):
    leader = make_user()
    project = make_project(planned_end=datetime.date(2030, 5, 1))
    ProjectMember.objects.create(project=project, user=leader, added_by=coordinator)
    body = run(client_for(coordinator), project, "start", leader_id=leader.pk).json()
    assert body["leader"]["id"] == leader.pk
    assert body["members"] == []  # o líder não se repete como colaborador (RN-01)
    assert body["actual_start"] == timezone.localdate().isoformat()
    assert body["baseline_end"] == "2030-05-01"


@pytest.mark.django_db
def test_real_start_and_baseline_survive_a_new_start(
    client_for, coordinator, make_user, make_project
):
    first = {"actual_start": datetime.date(2026, 3, 1), "baseline_end": datetime.date(2026, 6, 1)}
    project = make_project(planned_end=datetime.date(2030, 5, 1), **first)
    body = run(client_for(coordinator), project, "start", leader_id=make_user().pk).json()
    assert (body["actual_start"], body["baseline_end"]) == ("2026-03-01", "2026-06-01")


@pytest.mark.django_db
@pytest.mark.parametrize(
    "person",
    [{"role": User.Role.VIEWER}, {"is_active": False}, {"password": None}],
    ids=["visualizador", "desativada", "convite pendente"],
)
def test_only_active_people_who_work_can_lead(
    client_for, coordinator, make_user, make_project, person
):
    project = make_project()
    response = run(client_for(coordinator), project, "start", leader_id=make_user(**person).pk)
    assert response.status_code == 400
    assert "leader_id" in response.json()["fields"]
    project.refresh_from_db()
    assert project.status == Status.PLANNING


@pytest.mark.django_db
def test_completing_and_reopening_handle_the_end_date(
    client_for, coordinator, make_user, make_project
):
    project = make_project(Status.IN_PROGRESS)
    client = client_for(coordinator)
    assert run(client, project, "complete").json()["actual_end"] == (
        timezone.localdate().isoformat()
    )
    new_leader = make_user()
    body = run(client, project, "reopen", leader_id=new_leader.pk, reason="Faltou algo.").json()
    assert body["actual_end"] is None
    assert body["leader"]["id"] == new_leader.pk


@pytest.mark.django_db
def test_reactivated_project_returns_without_leader(
    client_for, coordinator, make_user, make_project
):
    project = make_project(Status.CANCELLED, leader=make_user())
    body = run(client_for(coordinator), project, "reactivate", reason="Voltou.").json()
    assert body["leader"] is None


@pytest.mark.django_db(transaction=True)
def test_simultaneous_starts_have_one_winner(client_for, coordinator, make_user, make_project):
    project = make_project()
    people = [make_user() for _ in range(5)]
    barrier = Barrier(len(people))

    def start(leader):
        try:
            client = client_for(coordinator)
            barrier.wait()
            return run(client, project, "start", leader_id=leader.pk).status_code
        finally:
            connection.close()

    with ThreadPoolExecutor(len(people)) as pool:
        codes = sorted(pool.map(start, people))
    assert codes == [200, 409, 409, 409, 409]
