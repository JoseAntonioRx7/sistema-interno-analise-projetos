import pytest

from apps.projects.models import Category, Project, ProjectLink, ProjectMember

from .forms import form_of

Status = Project.Status
MANAGERS = {"admin", "coordinator"}
WITH_LEADER = MANAGERS | {"leader"}
EVERYONE = {"admin", "coordinator", "leader", "collaborator", "outsider", "viewer"}

REASON = {"reason": "Motivo."}
LINK = {"title": "Documento", "url": "https://exemplo.local/doc"}

# Matriz de docs/02, seção 6: rota, status inicial, corpo, sucesso e quem pode.
ROUTES = [
    ("GET", "", Status.IN_PROGRESS, None, 200, EVERYONE),
    ("GET", "/activity", Status.IN_PROGRESS, None, 200, EVERYONE),
    ("PUT", "", Status.IN_PROGRESS, "form", 200, WITH_LEADER),
    ("DELETE", "", Status.IN_PROGRESS, None, 204, {"admin"}),
    ("POST", "/publish", Status.PLANNING, None, 200, MANAGERS),
    ("POST", "/withdraw", Status.AVAILABLE, None, 200, MANAGERS),
    ("POST", "/start", Status.PLANNING, "leader", 200, MANAGERS),
    ("POST", "/claim", Status.AVAILABLE, None, 200, EVERYONE - {"viewer"}),
    ("POST", "/assign-leader", Status.AVAILABLE, "leader", 200, MANAGERS),
    ("POST", "/assign-leader", Status.IN_PROGRESS, "leader", 200, MANAGERS),
    ("POST", "/release", Status.IN_PROGRESS, REASON, 200, WITH_LEADER),
    ("POST", "/hold", Status.IN_PROGRESS, REASON, 200, WITH_LEADER),
    ("POST", "/block", Status.IN_PROGRESS, REASON, 200, WITH_LEADER),
    ("POST", "/resume", Status.BLOCKED, None, 200, WITH_LEADER),
    ("POST", "/complete", Status.IN_PROGRESS, None, 200, MANAGERS),
    ("GET", "/tasks", Status.IN_PROGRESS, None, 200, EVERYONE),
    ("POST", "/reopen", Status.COMPLETED, "leader", 200, MANAGERS),
    ("POST", "/cancel", Status.IN_PROGRESS, REASON, 200, MANAGERS),
    ("POST", "/reactivate", Status.CANCELLED, REASON, 200, MANAGERS),
    ("POST", "/members", Status.IN_PROGRESS, "member", 201, WITH_LEADER),
    ("DELETE", "/members/{member}", Status.IN_PROGRESS, None, 200, WITH_LEADER),
    ("POST", "/links", Status.IN_PROGRESS, LINK, 201, WITH_LEADER),
    ("DELETE", "/links/{link}", Status.IN_PROGRESS, None, 200, WITH_LEADER),
]


@pytest.mark.django_db
@pytest.mark.parametrize(("method", "path", "status", "body", "success", "allowed"), ROUTES)
@pytest.mark.parametrize("who", [*sorted(EVERYONE), None])
def test_project_matrix(
    api, client_for, make_user, make_project, who, method, path, status, body, success, allowed
):
    person = make_user(who if who in {"admin", "coordinator", "viewer"} else "member")
    values = {"leader": person} if who == "leader" and status not in Project.WITHOUT_LEADER else {}
    project = make_project(status, **values)
    member = person if who == "collaborator" else make_user()
    ProjectMember.objects.create(project=project, user=member, added_by=project.created_by)
    link = ProjectLink.objects.create(project=project, created_by=project.created_by, **LINK)
    bodies = {
        "form": form_of(project, name="Outro nome"),
        "leader": {"leader_id": make_user().pk} | REASON,
        "member": {"user_id": make_user().pk},
    }
    response = (client_for(person) if who else api).api(
        method,
        f"/projects/{project.pk}{path.format(member=member.pk, link=link.pk)}",
        bodies[body] if isinstance(body, str) else body,
    )
    denied = 401 if who is None else 403
    assert response.status_code == (success if who in allowed else denied), response.content


@pytest.mark.django_db
@pytest.mark.parametrize("role", ["admin", "coordinator", "member", "viewer"])
def test_only_coordination_creates_projects_and_categories(client_for, make_user, role):
    client = client_for(make_user(role))
    expected = 201 if role in MANAGERS else 403
    form = form_of(Project(name="Novo", objective="Testar.", version=1))
    assert client.api("POST", "/projects", form).status_code == expected
    assert client.api("POST", "/categories", {"name": "Dados"}).status_code == expected
    category = Category.objects.create(name="Marketing")
    body = {"name": "Vendas", "is_active": True}
    response = client.api("PUT", f"/categories/{category.pk}", body)
    assert response.status_code == (200 if role in MANAGERS else 403)
    assert client.api("GET", "/categories").status_code == 200


@pytest.mark.django_db
def test_allowed_actions_follow_person_and_status(client_for, admin, make_user, make_project):
    leader, outsider = make_user(), make_user()
    project = make_project(Status.IN_PROGRESS, leader=leader)

    def actions(person):
        return client_for(person).api("GET", f"/projects/{project.pk}").json()["allowed_actions"]

    assert actions(outsider) == []
    assert actions(leader) == ["edit", "manage_members", "release", "hold", "block"]
    assert actions(admin) == [
        "edit",
        "manage_members",
        "assign_leader",
        "release",
        "hold",
        "block",
        "complete",
        "cancel",
        "delete",
    ]


@pytest.mark.django_db
@pytest.mark.parametrize("status", Project.CLOSED)
def test_closed_projects_are_read_only(client_for, admin, make_user, make_project, status):
    project = make_project(status)
    client = client_for(admin)
    path = f"/projects/{project.pk}"
    calls = [
        client.api("PUT", path, form_of(project, name="Outro")),
        client.api("POST", f"{path}/members", {"user_id": make_user().pk}),
        client.api("POST", f"{path}/links", LINK),
    ]
    assert [call.status_code for call in calls] == [409, 409, 409]


@pytest.mark.django_db
def test_people_list_has_only_who_can_work_and_hides_the_load(
    client_for, coordinator, make_user, make_project
):
    active = make_user()
    make_project(Status.IN_PROGRESS, leader=active)
    make_project(Status.COMPLETED, leader=active)
    make_user("viewer")
    make_user(is_active=False)
    make_user(password=None)

    def load(viewer):
        people = client_for(viewer).api("GET", "/people").json()
        assert all(set(person) == {"id", "full_name", "leading"} for person in people)
        return {person["id"]: person["leading"] for person in people}

    # Só conta projetos em curso. Integrante vê a própria carga; a dos outros, só a coordenação.
    assert load(active)[active.pk] == 1
    other = make_user()
    assert load(other) == {active.pk: None, coordinator.pk: None, other.pk: 0}
    assert load(coordinator)[active.pk] == 1
