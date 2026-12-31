import datetime

import pytest
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.activity.models import ActivityLog
from apps.comments.models import Comment
from apps.projects.models import Project
from apps.tasks.models import Task
from tests.concurrency import at_the_same_time

Status = Project.Status


def move(client, task, status):
    return client.api("POST", f"/tasks/{task.pk}/move", {"status": status})


@pytest.mark.django_db
def test_create_and_edit_keep_the_previous_values(
    client_for, coordinator, make_user, make_project, join, form, history
):
    leader, helper = make_user(full_name="Lia Demo"), make_user(full_name="Rui Demo")
    project = make_project(Status.IN_PROGRESS, leader=leader)
    join(project, helper)
    client = client_for(coordinator)
    path = f"/projects/{project.pk}/tasks"
    body = client.api("POST", path, form(title=" Revisar ", assignee_id=leader.pk)).json()
    assert (body["title"], body["status"], body["version"]) == ("Revisar", "todo", 1)

    task = Task.objects.get()
    edit = form(task, assignee_id=helper.pk, due_date="2030-05-01", description="Detalhes.")
    body = client.api("PUT", f"/tasks/{task.pk}", edit).json()
    assert (body["assignee"]["id"], body["due_date"], body["version"]) == (
        helper.pk,
        "2030-05-01",
        2,
    )
    changes = {
        "description": ["", "Detalhes."],
        "due_date": [None, "2030-05-01"],
        "assignee": [leader.pk, helper.pk],
    }
    assert history(project) == [
        ("task.created", "Clara Demo", {}),
        ("task.updated", "Clara Demo", changes),
    ]
    for path in [f"/projects/{project.pk}/activity", f"/tasks/{task.pk}/activity"]:
        entry = client.api("GET", path).json()["results"][0]
        assert entry["task"] == {"id": task.pk, "title": "Revisar"}
        assert entry["previous_person"]["full_name"] == "Lia Demo"
        assert entry["target_user"]["full_name"] == "Rui Demo"

    stale = client.api("PUT", f"/tasks/{task.pk}", edit | {"title": "Outro"})
    assert (stale.status_code, stale.json()["code"]) == (409, "stale_version")
    same = client.api("PUT", f"/tasks/{task.pk}", edit | {"version": 2})
    assert (same.status_code, same.json()["version"]) == (200, 2)
    assert ActivityLog.objects.count() == 2


@pytest.mark.django_db
def test_invalid_values_point_to_the_field(client_for, coordinator, make_project, form):
    path = f"/projects/{make_project(Status.IN_PROGRESS).pk}/tasks"
    client = client_for(coordinator)
    dates = {"start_date": "2030-02-01", "due_date": "2030-01-01"}
    for changes, field in [({"title": " "}, "title"), (dates, "due_date")]:
        response = client.api("POST", path, form(**changes))
        assert (response.status_code, list(response.json()["fields"])) == (400, [field])


@pytest.mark.django_db
def test_only_active_participants_receive_tasks(
    client_for, coordinator, make_user, make_project, join, form
):
    """RN-13 e RN-20: nem gente de fora, nem quem colaborava e não pode mais trabalhar."""
    project = make_project(Status.IN_PROGRESS)
    viewer, inactive = make_user("viewer"), make_user(is_active=False)
    join(project, viewer, inactive)
    client = client_for(coordinator)
    for person in [viewer, inactive, make_user(), coordinator]:
        response = client.api("POST", f"/projects/{project.pk}/tasks", form(assignee_id=person.pk))
        assert (response.status_code, list(response.json()["fields"])) == (400, ["assignee_id"])


@pytest.mark.django_db
def test_a_collaborator_only_decides_for_themselves(
    client_for, make_user, make_project, make_task, join, form
):
    helper, other = make_user(), make_user()
    project = make_project(Status.IN_PROGRESS)
    join(project, helper, other)
    client = client_for(helper)
    mine = make_task(project, created_by=helper, assignee=helper)
    body = client.api("PUT", f"/tasks/{mine.pk}", form(mine, assignee_id=None)).json()
    assert body["assignee"] is None

    busy = make_task(project, created_by=helper, assignee=other)
    path = f"/tasks/{busy.pk}"
    assert client.api("PUT", path, form(busy, assignee_id=None)).status_code == 403
    # O restante da tarefa que criou continua editável.
    assert client.api("PUT", path, form(busy, title="Novo")).status_code == 200


@pytest.mark.django_db
@pytest.mark.parametrize("old", Task.Status.values)
@pytest.mark.parametrize("new", Task.Status.values)
def test_any_status_reaches_any_other(client_for, coordinator, make_task, history, old, new):
    """RN-21, com a data de conclusão gravada e apagada pelo sistema."""
    done = timezone.now() if old == "done" else None
    task = make_task(status=old, completed_at=done)
    body = move(client_for(coordinator), task, new).json()
    assert (body["status"], body["completed_at"] is not None) == (new, new == "done")
    task.refresh_from_db()
    if old == new:
        assert history(task.project) == []
        return
    assert (task.started_at is not None) == (new != "todo")
    log = {"done": "completed"}.get(new, "reopened" if old == "done" else "moved")
    assert history(task.project) == [(f"task.{log}", "Clara Demo", {"status": [old, new]})]


@pytest.mark.django_db
def test_reopening_frees_a_task_whose_owner_has_left(client_for, coordinator, make_user, make_task):
    task = make_task(status="done", completed_at=timezone.now(), assignee=make_user())
    assert move(client_for(coordinator), task, "todo").json()["assignee"] is None


@pytest.mark.django_db
def test_late_follows_the_date_the_status_and_the_project(make_project, make_task):
    yesterday = timezone.localdate() - datetime.timedelta(days=1)
    assert make_task(due_date=yesterday).days_late == 1
    assert make_task(due_date=timezone.localdate()).days_late == 0
    assert make_task(due_date=yesterday, status="done", completed_at=timezone.now()).days_late == 0
    assert make_task(make_project(Status.CANCELLED), due_date=yesterday).days_late == 0


@pytest.mark.django_db
def test_progress_counts_only_what_exists(client_for, coordinator, make_project, make_task):
    project = make_project(Status.IN_PROGRESS)
    client = client_for(coordinator)

    def progress():
        detail = client.api("GET", f"/projects/{project.pk}").json()["progress"]
        assert client.api("GET", "/projects").json()["results"][0]["progress"] == detail
        return detail["done"], detail["total"], detail["percent"]

    assert progress() == (0, 0, None)  # sem tarefas não é 0%
    done = {"status": "done", "completed_at": timezone.now()}
    for _ in range(199):
        make_task(project, **done)
    task = make_task(project)
    assert progress() == (199, 200, 99)  # para baixo: 99,5% ainda não é tudo
    assert client.api("DELETE", f"/tasks/{task.pk}").status_code == 204
    assert progress() == (199, 199, 100)
    assert client.api("GET", f"/tasks/{task.pk}").status_code == 404
    assert Task._base_manager.filter(pk=task.pk).exists()


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("status", "start", "end", "expected"),
    [
        (Status.IN_PROGRESS, -5, 5, 50),
        (Status.BLOCKED, -1, 2, 33),
        (Status.ON_HOLD, -9, -2, 100),
        (Status.IN_PROGRESS, 0, 0, 100),
        (Status.IN_PROGRESS, -5, None, None),
        (Status.COMPLETED, -5, 5, None),
        (Status.AVAILABLE, None, 5, None),
    ],
)
def test_elapsed_time(make_project, status, start, end, expected):
    """Traço do prazo na barra de progresso (UX-01)."""
    today = timezone.localdate()

    def day(offset):
        return None if offset is None else today + datetime.timedelta(days=offset)

    values = {"actual_end": today} if status == Status.COMPLETED else {}
    project = make_project(status, actual_start=day(start), planned_end=day(end), **values)
    assert project.elapsed_percent == expected


@pytest.mark.django_db
def test_a_project_is_only_completed_without_open_tasks(
    client_for, coordinator, make_user, make_project, make_task
):
    """RN-09: o líder conclui o que tem tarefas, todas prontas. Sem nenhuma, a coordenação."""
    leader = make_user()
    project = make_project(Status.IN_PROGRESS, leader=leader)
    path = f"/projects/{project.pk}"
    client = client_for(leader)
    assert "complete" not in client.api("GET", path).json()["allowed_actions"]
    assert client.api("POST", f"{path}/complete").status_code == 403

    task = make_task(project)
    assert "complete" in client.api("GET", path).json()["allowed_actions"]
    for person in [leader, coordinator]:
        refused = client_for(person).api("POST", f"{path}/complete")
        assert (refused.status_code, refused.json()["code"]) == (409, "open_tasks")
        assert refused.json()["message"].startswith("Ainda falta 1 tarefa.")
    move(client, task, "done")
    assert client.api("POST", f"{path}/complete").json()["status"] == "completed"


@pytest.mark.django_db
def test_leaving_the_project_frees_only_the_open_tasks(
    client_for, coordinator, make_user, make_project, make_task, join, history
):
    """RN-07 e RN-23: devolver, trocar o líder e remover colaborador."""
    leader, helper = make_user(full_name="Lia Demo"), make_user(full_name="Rui Demo")
    client = client_for(coordinator)
    cases = [
        (leader, "POST", "/release", {"reason": "Férias."}),
        (leader, "POST", "/assign-leader", {"leader_id": helper.pk}),
        (helper, "DELETE", f"/members/{helper.pk}", None),
    ]
    for person, method, path, body in cases:
        project = make_project(Status.IN_PROGRESS, leader=leader)
        join(project, helper)
        stays = helper if person == leader else leader
        opened, kept = make_task(project, assignee=person), make_task(project, assignee=stays)
        done = make_task(project, assignee=person, status="done", completed_at=timezone.now())
        assert client.api(method, f"/projects/{project.pk}{path}", body).status_code == 200
        for task in [opened, kept, done]:
            task.refresh_from_db()
        assert (opened.assignee, opened.version) == (None, 2)
        assert (kept.assignee, done.assignee) == (stays, person)
        assert history(project)[-1] == ("task.unassigned", "Clara Demo", {"count": 1})


@pytest.mark.django_db
@pytest.mark.parametrize("how", ["deactivate", "viewer"])
def test_who_stops_working_leaves_no_open_task(
    client_for, admin, make_user, make_project, make_task, join, how
):
    """RN-13 e RN-34, inclusive em projeto cancelado, que pode ser reativado."""
    person = make_user()
    running, cancelled = make_project(Status.ON_HOLD), make_project(Status.CANCELLED)
    join(running, person)
    join(cancelled, person)
    for project in [running, running, cancelled]:
        make_task(project, assignee=person)
    client = client_for(admin)
    work = client.api("GET", f"/users/{person.pk}/open-work").json()
    assert work == {"projects": [], "open_tasks": 3}
    if how == "deactivate":
        response = client.api("POST", f"/users/{person.pk}/deactivate", {})
    else:
        body = {"full_name": person.full_name, "email": person.email, "role": "viewer"}
        response = client.api("PUT", f"/users/{person.pk}", body)
    assert response.status_code == 200
    assert not Task.objects.filter(assignee=person).exists()
    logs = ActivityLog.objects.filter(action="task.unassigned", target_user=person)
    assert {log.project_id: log.changes["count"] for log in logs} == {
        running.pk: 2,
        cancelled.pk: 1,
    }


@pytest.mark.django_db
def test_my_tasks_are_open_mine_and_by_deadline(
    client_for, make_user, make_project, make_task, join
):
    person = make_user()
    project = make_project(Status.IN_PROGRESS)
    join(project, person)
    today = timezone.localdate()
    make_task(project, title="Sem prazo", assignee=person)
    make_task(project, title="Depois", assignee=person, due_date=today)
    make_task(project, title="Antes", assignee=person, due_date=today - datetime.timedelta(days=2))
    make_task(project, title="Feita", assignee=person, status="done", completed_at=timezone.now())
    make_task(project, title="De ninguém")
    make_task(make_project(Status.CANCELLED), title="Encerrado", assignee=person)
    deleted = make_project(Status.IN_PROGRESS, deleted_at=timezone.now())
    make_task(deleted, title="Excluído", assignee=person)
    tasks = client_for(person).api("GET", "/tasks").json()
    assert [task["title"] for task in tasks] == ["Antes", "Depois", "Sem prazo"]
    assert (tasks[0]["days_late"], tasks[0]["project"]["id"]) == (2, project.pk)


@pytest.mark.django_db
def test_comments_can_be_edited_and_removed_without_leaving_the_text(
    client_for, admin, make_user, make_task, history
):
    author = make_user(full_name="Rui Demo")
    task = make_task()
    client = client_for(author)
    body = client.api("POST", f"/tasks/{task.pk}/comments", {"body": " Oi. "}).json()
    [comment] = body["comments"]
    assert (comment["body"], comment["edited_at"], comment["allowed_actions"]) == (
        "Oi.",
        None,
        ["edit", "delete"],
    )
    path = f"/tasks/{task.pk}/comments/{comment['id']}"
    assert client.api("PUT", path, {"body": " "}).status_code == 400
    edited = client.api("PUT", path, {"body": "Olá."}).json()["comments"][0]
    assert (edited["body"], edited["edited_at"] is not None) == ("Olá.", True)

    listed = client.api("GET", f"/projects/{task.project_id}/tasks").json()["tasks"][0]
    assert listed["comment_count"] == 1
    assert client_for(admin).api("DELETE", path).json()["comments"] == []
    assert (
        client.api("GET", f"/projects/{task.project_id}/tasks").json()["tasks"][0]["comment_count"]
        == 0
    )
    assert client.api("DELETE", path).status_code == 404
    assert history(task.project) == [
        ("task.commented", "Rui Demo", {}),
        ("task.comment_edited", "Rui Demo", {}),
        ("task.comment_deleted", "Admin Demo", {}),
    ]


@pytest.mark.django_db
@pytest.mark.parametrize(
    "values",
    [
        {"status": "outro"},
        {"priority": "outra"},
        {"status": "done"},
        {"completed_at": timezone.now()},
        {"start_date": datetime.date(2030, 2, 1), "due_date": datetime.date(2030, 1, 1)},
    ],
)
def test_database_refuses_what_the_service_should_prevent(make_task, values):
    with pytest.raises(IntegrityError), transaction.atomic():
        make_task(**values)


@pytest.mark.django_db
def test_lists_use_a_fixed_number_of_queries(
    client_for, coordinator, make_project, make_task, django_assert_max_num_queries
):
    project = make_project(Status.IN_PROGRESS)
    for number in range(15):
        task = make_task(project, title=str(number), assignee=project.leader)
        Comment.objects.create(task=task, author=coordinator, body="Oi.")
        make_task(make_project(Status.IN_PROGRESS))
    client = client_for(coordinator)
    for path in [f"/projects/{project.pk}/tasks", "/projects", f"/projects/{project.pk}/activity"]:
        with django_assert_max_num_queries(8):
            assert client.api("GET", path).status_code == 200


@pytest.mark.django_db(transaction=True)
def test_only_one_person_takes_a_free_task(client_for, make_user, make_project, make_task, join):
    project = make_project(Status.IN_PROGRESS)
    people = [make_user() for _ in range(20)]
    join(project, *people)
    task = make_task(project)
    clients = [client_for(person) for person in people]
    responses = at_the_same_time(
        [lambda c=c: c.api("POST", f"/tasks/{task.pk}/take") for c in clients]
    )
    codes = [response.status_code for response in responses]
    assert (codes.count(200), codes.count(409)) == (1, 19)
    winner = people[codes.index(200)]
    messages = {r.json()["message"] for r in responses if r.status_code == 409}
    assert messages == {f"Esta tarefa já está com {winner.full_name}."}


@pytest.mark.django_db(transaction=True)
def test_no_open_task_survives_in_a_completed_project(
    client_for, coordinator, make_user, make_project, make_task, form
):
    """Criar uma tarefa enquanto o projeto é concluído: uma das duas é recusada."""
    for _ in range(12):
        project = make_project(Status.IN_PROGRESS)
        make_task(project, status="done", completed_at=timezone.now())
        path = f"/projects/{project.pk}"
        first, second = client_for(coordinator), client_for(project.leader)
        done, created = at_the_same_time(
            [
                lambda c=first, p=path: c.api("POST", f"{p}/complete"),
                lambda c=second, p=path: c.api("POST", f"{p}/tasks", form()),
            ]
        )
        assert {(done.status_code, created.status_code)} <= {(200, 409), (409, 201)}


@pytest.mark.django_db(transaction=True)
def test_nobody_receives_a_task_while_being_deactivated(
    client_for, admin, coordinator, make_user, make_project, make_task, join, form
):
    """Atribuir e desativar ao mesmo tempo não trava nem deixa tarefa com conta inativa."""
    for _ in range(12):
        person, project = make_user(), make_project(Status.IN_PROGRESS)
        join(project, person)
        make_task(project, assignee=person)
        task = make_task(project)
        first, second = client_for(admin), client_for(coordinator)
        body = form(task, assignee_id=person.pk)
        removed, assigned = at_the_same_time(
            [
                lambda c=first, u=person: c.api("POST", f"/users/{u.pk}/deactivate", {}),
                lambda c=second, t=task, b=body: c.api("PUT", f"/tasks/{t.pk}", b),
            ]
        )
        assert removed.status_code in {200, 409}
        assert assigned.status_code in {200, 400}
        person.refresh_from_db()
        assert person.is_active or not Task.objects.open().filter(assignee=person).exists()
