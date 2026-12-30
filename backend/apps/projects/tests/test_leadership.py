import datetime
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from django.db import connection
from django.utils import timezone

from apps.accounts.models import User
from apps.activity.models import ActivityLog
from apps.projects.models import Project, ProjectLink, ProjectMember

Status = Project.Status


def run(client, project, action, **body):
    return client.api("POST", f"/projects/{project.pk}/{action}", body)


def at_the_same_time(calls):
    """Executa as chamadas juntas, cada uma com a própria conexão, e devolve as respostas."""
    barrier = Barrier(len(calls))

    def execute(call):
        try:
            barrier.wait()
            return call()
        finally:
            connection.close()

    with ThreadPoolExecutor(len(calls)) as pool:
        return list(pool.map(execute, calls))


@pytest.mark.django_db
def test_claiming_starts_the_project_with_me_as_leader(client_for, make_user, make_project):
    person = make_user()
    project = make_project(Status.AVAILABLE, planned_end=datetime.date(2030, 5, 1))
    ProjectMember.objects.create(project=project, user=person, added_by=project.created_by)
    body = run(client_for(person), project, "claim").json()
    assert (body["status"], body["leader"]["id"]) == ("in_progress", person.pk)
    assert body["members"] == []  # colaborador que assume deixa de constar como tal (RN-01)
    assert body["actual_start"] == timezone.localdate().isoformat()
    assert body["baseline_end"] == "2030-05-01"
    assert "release" in body["allowed_actions"]


@pytest.mark.django_db
def test_late_claim_says_who_got_there_first(client_for, make_user, make_project):
    winner = make_user(full_name="Caio Demo")
    project = make_project(Status.AVAILABLE)
    assert run(client_for(winner), project, "claim").status_code == 200
    late = run(client_for(make_user()), project, "claim")
    assert (late.status_code, late.json()["code"]) == (409, "project_already_claimed")
    assert late.json()["message"] == "Este projeto já foi assumido por Caio Demo."
    again = run(client_for(winner), project, "claim")
    assert (again.status_code, again.json()["message"]) == (409, "Você já lidera este projeto.")


@pytest.mark.django_db(transaction=True)
def test_fifty_simultaneous_claims_have_one_winner(client_for, make_user, make_project):
    project = make_project(Status.AVAILABLE)
    people = [make_user() for _ in range(50)]
    clients = [client_for(person) for person in people]
    responses = at_the_same_time([lambda c=c: run(c, project, "claim") for c in clients])

    codes = [response.status_code for response in responses]
    assert (codes.count(200), codes.count(409)) == (1, 49)
    winner = people[codes.index(200)]
    project.refresh_from_db()
    assert project.leader == winner
    messages = {r.json()["message"] for r in responses if r.status_code == 409}
    assert messages == {f"Este projeto já foi assumido por {winner.full_name}."}
    assert ActivityLog.objects.filter(project=project, action="project.claimed").count() == 1


@pytest.mark.django_db
def test_releasing_keeps_the_work_and_the_first_start(client_for, make_user, make_project, history):
    leader, helper = make_user(full_name="Lia Demo"), make_user()
    project = make_project(Status.BLOCKED, leader=leader, baseline_end=datetime.date(2030, 1, 1))
    ProjectMember.objects.create(project=project, user=helper, added_by=leader)
    ProjectLink.objects.create(
        project=project, title="Doc", url="https://exemplo.local", created_by=leader
    )
    client = client_for(leader)
    refused = run(client, project, "release", reason=" ")
    assert (refused.status_code, list(refused.json()["fields"])) == (400, ["reason"])

    body = run(client, project, "release", reason="Mudei de área.").json()
    assert (body["status"], body["leader"], body["status_reason"]) == ("available", None, "")
    assert [member["id"] for member in body["members"]] == [helper.pk]
    assert len(body["links"]) == 1
    assert body["allowed_actions"] == ["claim"]  # deixou de ser líder na hora
    changes = {"status": ["blocked", "available"], "reason": "Mudei de área."}
    assert history(project) == [("project.released", "Lia Demo", changes)]

    # Quem colaborava pode continuar o trabalho; início e prazo original não mudam (RN-06, RN-17).
    body = run(client_for(helper), project, "claim").json()
    assert (body["actual_start"], body["baseline_end"]) == ("2026-01-05", "2030-01-01")


@pytest.mark.django_db
def test_changing_the_leader_keeps_status_and_reason(
    client_for, coordinator, make_user, make_project
):
    old, new = make_user(full_name="Lia Demo"), make_user(full_name="Rui Demo")
    project = make_project(Status.BLOCKED, leader=old)
    client = client_for(coordinator)
    same = run(client, project, "assign-leader", leader_id=old.pk)
    assert (same.status_code, list(same.json()["fields"])) == (400, ["leader_id"])

    body = run(client, project, "assign-leader", leader_id=new.pk).json()
    assert (body["status"], body["status_reason"]) == ("blocked", "Motivo anterior.")
    assert (body["leader"]["id"], body["members"]) == (new.pk, [])
    entry = client.api("GET", f"/projects/{project.pk}/activity").json()["results"][0]
    assert entry["action"] == "project.leader_changed"
    assert entry["previous_leader"]["full_name"] == "Lia Demo"
    assert entry["target_user"]["full_name"] == "Rui Demo"


@pytest.mark.django_db
@pytest.mark.parametrize("person", [{"role": "viewer"}, {"is_active": False}, {"password": None}])
def test_who_cannot_work_cannot_be_assigned(
    client_for, coordinator, make_user, make_project, person
):
    project = make_project(Status.AVAILABLE)
    leader_id = make_user(**person).pk
    response = run(client_for(coordinator), project, "assign-leader", leader_id=leader_id)
    assert (response.status_code, list(response.json()["fields"])) == (400, ["leader_id"])


def deactivate(client, user, *handovers):
    body = {"handovers": [{"project_id": p.pk, "leader_id": to and to.pk} for p, to in handovers]}
    return client.api("POST", f"/users/{user.pk}/deactivate", body)


@pytest.mark.django_db
def test_deactivating_a_leader_requires_a_destination_for_each_project(
    client_for, admin, make_user, make_project, history
):
    leader, heir = make_user(), make_user()
    running = make_project(Status.IN_PROGRESS, name="Um", leader=leader)
    on_hold = make_project(Status.ON_HOLD, name="Dois", leader=leader)
    done = make_project(Status.COMPLETED, leader=leader)
    client = client_for(admin)
    listed = client.api("GET", f"/users/{leader.pk}/led-projects").json()
    assert [project["name"] for project in listed] == ["Um", "Dois"]

    for incomplete in [[], [(running, heir)], [(running, heir), (on_hold, None), (done, heir)]]:
        refused = deactivate(client, leader, *incomplete)
        assert refused.status_code == 409
        assert refused.json()["code"] == "projects_without_destination"

    body = deactivate(client, leader, (running, heir), (on_hold, None)).json()
    assert (body["status"], body["leading"]) == ("inactive", 0)
    for project in [running, on_hold, done]:
        project.refresh_from_db()
    assert (running.status, running.leader) == ("in_progress", heir)
    assert (on_hold.status, on_hold.leader) == ("available", None)
    assert done.leader == leader  # o que já terminou preserva a autoria
    assert history(running) == [
        ("project.leader_changed", "Admin Demo", {"leader": [leader.pk, heir.pk]})
    ]
    reason = "A conta de quem liderava foi desativada."
    changes = {"status": ["on_hold", "available"], "reason": reason}
    assert history(on_hold) == [("project.released", "Admin Demo", changes)]


@pytest.mark.django_db
def test_an_invalid_heir_undoes_everything(client_for, admin, make_user, make_project):
    leader = make_user()
    first = make_project(Status.IN_PROGRESS, leader=leader)
    second = make_project(Status.IN_PROGRESS, leader=leader)
    for heir in [make_user("viewer"), leader]:
        response = deactivate(client_for(admin), leader, (first, None), (second, heir))
        assert (response.status_code, list(response.json()["fields"])) == (400, ["handovers"])
        leader.refresh_from_db()
        first.refresh_from_db()
        assert (leader.is_active, first.leader) == (True, leader)
    assert not ActivityLog.objects.exists()


@pytest.mark.django_db
def test_a_leader_cannot_become_a_viewer(client_for, admin, make_user, make_project):
    leader = make_user()
    project = make_project(Status.IN_PROGRESS, leader=leader)
    client = client_for(admin)
    body = {"full_name": leader.full_name, "email": leader.email, "role": "viewer"}
    refused = client.api("PUT", f"/users/{leader.pk}", body)
    assert (refused.status_code, refused.json()["code"]) == (409, "leads_projects")
    run(client, project, "release", reason="Troca de função.")
    assert client.api("PUT", f"/users/{leader.pk}", body).status_code == 200


@pytest.mark.django_db
def test_led_projects_are_only_for_who_manages_accounts(client_for, coordinator, make_user):
    path = f"/users/{make_user().pk}/led-projects"
    assert client_for(coordinator).api("GET", path).status_code == 403


@pytest.mark.django_db(transaction=True)
def test_nobody_is_deactivated_while_claiming(client_for, admin, make_user, make_project):
    """Assumir e ser desativado ao mesmo tempo: um dos dois é recusado."""
    for _ in range(15):
        person, project = make_user(), make_project(Status.AVAILABLE)
        claimer, manager = client_for(person), client_for(admin)
        claim, removal = at_the_same_time(
            [
                lambda c=claimer, p=project: run(c, p, "claim"),
                lambda m=manager, u=person: deactivate(m, u),
            ]
        )
        assert (claim.status_code, removal.status_code) in {(200, 409), (403, 200), (401, 200)}
        project.refresh_from_db()
        person.refresh_from_db()
        assert project.leader is None or person.is_active


@pytest.mark.django_db(transaction=True)
def test_leader_change_and_deactivation_do_not_deadlock(
    client_for, admin, coordinator, make_user, make_project
):
    """As duas alterações disputam o mesmo projeto e a mesma conta, em sentidos opostos."""
    second_admin = make_user(User.Role.ADMIN)
    for _ in range(15):
        leader = make_user()
        project = make_project(Status.IN_PROGRESS, leader=leader)
        manager, other = client_for(second_admin), client_for(coordinator)
        removal, change = at_the_same_time(
            [
                lambda m=manager, u=leader, p=project: deactivate(m, u, (p, admin)),
                lambda o=other, p=project: run(o, p, "assign-leader", leader_id=second_admin.pk),
            ]
        )
        assert removal.status_code in {200, 409}
        assert change.status_code == 200
        project.refresh_from_db()
        assert project.leader in {admin, second_admin}
