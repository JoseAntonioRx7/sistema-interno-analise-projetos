import pytest

from apps.comments.models import Comment
from apps.projects.models import Project

Status = Project.Status
MANAGERS = {"admin", "coordinator"}
WITH_LEADER = MANAGERS | {"leader"}
WRITERS = WITH_LEADER | {"creator", "assignee"}
TEAM = WRITERS | {"helper"}
WORKERS = TEAM | {"outsider"}
EVERYONE = WORKERS | {"viewer"}

MOVE = {"status": "in_review"}
COMMENT = {"body": "Combinado."}

# Matriz de docs/02, seção 6. Todos, menos o de fora e o Visualizador, estão no projeto.
ROUTES = [
    ("GET", "/tasks/{task}", None, 200, EVERYONE),
    ("GET", "/tasks/{task}/activity", None, 200, EVERYONE),
    ("GET", "/projects/{project}/tasks", None, 200, EVERYONE),
    ("POST", "/projects/{project}/tasks", "new", 201, TEAM),
    ("POST", "/projects/{project}/tasks", "new_for_other", 201, WITH_LEADER),
    ("PUT", "/tasks/{task}", "edit", 200, WRITERS),
    ("PUT", "/tasks/{task}", "assign_other", 200, WITH_LEADER),
    ("POST", "/tasks/{task}/move", MOVE, 200, WRITERS),
    ("DELETE", "/tasks/{task}", None, 204, WITH_LEADER),
    ("POST", "/tasks/{free}/take", None, 200, {"leader", "creator", "assignee", "helper"}),
    ("POST", "/tasks/{task}/comments", COMMENT, 201, WORKERS),
    ("PUT", "/tasks/{task}/comments/{comment}", COMMENT, 200, {"helper"}),
    ("DELETE", "/tasks/{task}/comments/{comment}", None, 200, {"helper", "admin"}),
]


@pytest.fixture
def cast(make_user, make_project, make_task, join):
    """Uma pessoa por papel, uma tarefa com responsável, uma livre e um comentário."""
    people = {
        who: make_user(who if who in {"admin", "coordinator", "viewer"} else "member")
        for who in sorted(EVERYONE)
    }
    project = make_project(Status.IN_PROGRESS, leader=people["leader"])
    other = make_user()
    join(project, people["creator"], people["assignee"], people["helper"], other)
    task = make_task(project, created_by=people["creator"], assignee=people["assignee"])
    comment = Comment.objects.create(task=task, author=people["helper"], body="Oi.")
    return {
        "people": people,
        "project": project,
        "other": other,
        "task": task,
        "free": make_task(project),
        "comment": comment,
    }


@pytest.mark.django_db
@pytest.mark.parametrize(("method", "path", "body", "success", "allowed"), ROUTES)
@pytest.mark.parametrize("who", [*sorted(EVERYONE), None])
def test_task_matrix(api, client_for, cast, form, who, method, path, body, success, allowed):
    bodies = {
        "new": form(),
        "new_for_other": form(assignee_id=cast["other"].pk),
        "edit": form(cast["task"], title="Outro título"),
        "assign_other": form(cast["task"], assignee_id=cast["other"].pk),
    }
    ids = {name: cast[name].pk for name in ["project", "task", "free", "comment"]}
    client = client_for(cast["people"][who]) if who else api
    response = client.api(
        method, path.format(**ids), bodies[body] if isinstance(body, str) else body
    )
    denied = 401 if who is None else 403
    assert response.status_code == (success if who in allowed else denied), response.content


@pytest.mark.django_db
def test_allowed_actions_match_what_the_server_accepts(client_for, cast):
    def actions(who, task="task"):
        client = client_for(cast["people"][who])
        return client.api("GET", f"/tasks/{cast[task].pk}").json()["allowed_actions"]

    assert actions("leader") == ["edit", "move", "assign", "delete", "comment"]
    assert actions("coordinator", "free") == ["edit", "move", "assign", "delete", "comment"]
    assert actions("assignee") == ["edit", "move", "assign", "comment"]
    # Quem criou edita, mas não tira a tarefa de outra pessoa.
    assert actions("creator") == ["edit", "move", "comment"]
    assert actions("helper") == actions("outsider") == ["comment"]
    assert actions("helper", "free") == ["take", "comment"]
    assert actions("viewer") == []


@pytest.mark.django_db
def test_who_can_be_chosen_depends_on_the_person(client_for, cast):
    def choices(who):
        client = client_for(cast["people"][who])
        body = client.api("GET", f"/projects/{cast['project'].pk}/tasks").json()
        task = client.api("GET", f"/tasks/{cast['task'].pk}").json()
        assert body["assignees"] == task["assignees"]
        return body["can_create"], {person["id"] for person in body["assignees"]}

    people = cast["people"]
    team = {people[who].pk for who in ["leader", "creator", "assignee", "helper"]}
    assert choices("leader") == (True, team | {cast["other"].pk})
    assert choices("helper") == (True, {people["helper"].pk})
    assert choices("outsider") == choices("viewer") == (False, set())


@pytest.mark.django_db
@pytest.mark.parametrize("status", Project.WITHOUT_LEADER)
def test_before_the_start_only_coordination_plans_tasks(
    client_for, coordinator, make_user, make_project, make_task, join, form, status
):
    """RN-24. O colaborador de um projeto devolvido espera o novo líder."""
    helper = make_user()
    project = make_project(status)
    join(project, helper)
    task = make_task(project, created_by=helper)
    path = f"/projects/{project.pk}/tasks"
    client = client_for(helper)
    assert client.api("POST", path, form()).status_code == 403
    assert client.api("POST", f"/tasks/{task.pk}/move", MOVE).status_code == 403
    assert client.api("POST", f"/tasks/{task.pk}/take").status_code == 403
    assert client_for(coordinator).api("POST", path, form()).status_code == 201


@pytest.mark.django_db
@pytest.mark.parametrize("status", Project.CLOSED)
def test_tasks_of_closed_projects_are_read_only(
    client_for, admin, make_project, make_task, form, status
):
    project = make_project(status)
    task = make_task(project)
    comment = Comment.objects.create(task=task, author=admin, body="Oi.")
    client = client_for(admin)
    calls = [
        client.api("POST", f"/projects/{project.pk}/tasks", form()),
        client.api("PUT", f"/tasks/{task.pk}", form(task, title="Outro")),
        client.api("POST", f"/tasks/{task.pk}/move", MOVE),
        client.api("DELETE", f"/tasks/{task.pk}"),
        client.api("POST", f"/tasks/{task.pk}/comments", COMMENT),
        client.api("DELETE", f"/tasks/{task.pk}/comments/{comment.pk}"),
    ]
    assert [(call.status_code, call.json()["code"]) for call in calls] == [
        (409, "project_closed")
    ] * 6
    body = client.api("GET", f"/tasks/{task.pk}").json()
    assert body["allowed_actions"] == body["comments"][0]["allowed_actions"] == []
