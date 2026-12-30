import datetime
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from django.db import IntegrityError, connection, transaction
from django.utils import timezone

from apps.activity.models import ActivityLog
from apps.projects.models import Category, Project, ProjectLink, ProjectMember

from .conftest import form_of

Status = Project.Status
TODAY = timezone.localdate


def names(response):
    return [project["name"] for project in response.json()["results"]]


@pytest.mark.django_db
def test_create_starts_in_planning(client_for, coordinator, category, history):
    form = form_of(Project(name="  Portal  ", objective="Atender melhor.", category=category))
    body = client_for(coordinator).api("POST", "/projects", form).json()
    assert (body["name"], body["status"], body["leader"]) == ("Portal", "planning", None)
    assert body["category"]["name"] == "Produto"
    project = Project.objects.get(pk=body["id"])
    assert history(project) == [("project.created", "Clara Demo", {})]


@pytest.mark.django_db
def test_required_fields_and_date_order(client_for, coordinator):
    client = client_for(coordinator)
    form = form_of(Project(name=" ", objective=""))
    assert set(client.api("POST", "/projects", form).json()["fields"]) == {"name", "objective"}
    form |= {"name": "A", "objective": "B", "planned_start": "2026-05-02"}
    response = client.api("POST", "/projects", form | {"planned_end": "2026-05-01"})
    assert set(response.json()["fields"]) == {"planned_end"}


@pytest.mark.django_db
def test_update_logs_only_what_changed(client_for, coordinator, make_project, category, history):
    project = make_project()
    form = form_of(project, name="Novo nome", category=category.pk, planned_end="2030-01-31")
    body = client_for(coordinator).api("PUT", f"/projects/{project.pk}", form).json()
    assert body["version"] == 2
    assert history(project) == [
        (
            "project.updated",
            "Clara Demo",
            {
                "name": ["Projeto Demo", "Novo nome"],
                "category": [None, "Produto"],
                "planned_end": [None, "2030-01-31"],
            },
        )
    ]


@pytest.mark.django_db
def test_saving_without_changes_leaves_no_history(client_for, coordinator, make_project, history):
    project = make_project()
    response = client_for(coordinator).api("PUT", f"/projects/{project.pk}", form_of(project))
    assert response.json()["version"] == 1
    assert history(project) == []


@pytest.mark.django_db
def test_outdated_edit_is_refused(client_for, coordinator, make_project):
    project = make_project()
    client, path = client_for(coordinator), f"/projects/{project.pk}"
    assert client.api("PUT", path, form_of(project, name="Primeira")).status_code == 200
    second = client.api("PUT", path, form_of(project, name="Segunda"))
    assert (second.status_code, second.json()["code"]) == (409, "stale_version")
    project.refresh_from_db()
    assert project.name == "Primeira"


@pytest.mark.django_db(transaction=True)
def test_simultaneous_edits_have_one_winner(client_for, coordinator, make_project):
    project = make_project()
    barrier = Barrier(4)

    def edit(number):
        try:
            client = client_for(coordinator)
            barrier.wait()
            form = form_of(project, name=f"Versão {number}")
            return client.api("PUT", f"/projects/{project.pk}", form).status_code
        finally:
            connection.close()

    with ThreadPoolExecutor(4) as pool:
        assert sorted(pool.map(edit, range(4))) == [200, 409, 409, 409]


@pytest.mark.django_db
def test_first_deadline_after_start_becomes_the_baseline(client_for, coordinator, make_project):
    project = make_project(Status.IN_PROGRESS)
    client, path = client_for(coordinator), f"/projects/{project.pk}"
    first = client.api("PUT", path, form_of(project, planned_end="2030-01-10")).json()
    assert first["baseline_end"] == "2030-01-10"
    form = form_of(project, planned_end="2030-02-20", version=2)
    assert client.api("PUT", path, form).json()["baseline_end"] == "2030-01-10"


@pytest.mark.django_db
def test_late_is_calculated_and_the_due_day_is_on_time(client_for, coordinator, make_project):
    yesterday = TODAY() - datetime.timedelta(days=1)
    make_project(Status.IN_PROGRESS, name="Atrasado", planned_end=yesterday)
    make_project(Status.IN_PROGRESS, name="Vence hoje", planned_end=TODAY())
    make_project(Status.COMPLETED, name="Encerrado", planned_end=yesterday)
    make_project(Status.IN_PROGRESS, name="Sem prazo")
    client = client_for(coordinator)
    assert names(client.api("GET", "/projects?late=true")) == ["Atrasado"]
    results = client.api("GET", "/projects").json()["results"]
    assert [p["days_late"] for p in results] == [1, 0, 0, 0]
    # Abertos primeiro, por prazo; os sem prazo e os encerrados ficam no fim.
    assert [p["name"] for p in results] == ["Atrasado", "Vence hoje", "Sem prazo", "Encerrado"]


@pytest.mark.django_db
def test_filters(client_for, coordinator, make_user, make_project, category):
    joao = make_user(full_name="João Demo")
    make_project(Status.BLOCKED, name="Migração", leader=joao, priority="high")
    shared = make_project(name="Catálogo", category=category)
    ProjectMember.objects.create(project=shared, user=joao, added_by=coordinator)
    make_project(name="Outro")
    client = client_for(joao)

    def search(query):
        return sorted(names(client.api("GET", f"/projects?{query}")))

    assert search("search=migracao") == ["Migração"]
    assert search("search=joao") == ["Migração"]
    assert search("status=blocked") == ["Migração"]
    assert search("priority=high") == ["Migração"]
    assert search(f"category={category.pk}") == ["Catálogo"]
    assert search(f"leader={joao.pk}") == ["Migração"]
    assert search("mine=true") == ["Catálogo", "Migração"]
    assert client.api("GET", "/projects?status=inventado").status_code == 400


@pytest.mark.django_db
def test_list_is_paginated_with_constant_queries(
    client_for, coordinator, make_user, make_project, django_assert_max_num_queries
):
    for number in range(27):
        make_project(name=f"Projeto {number:02}")
    client = client_for(coordinator)
    with django_assert_max_num_queries(5):
        body = client.api("GET", "/projects").json()
    assert (body["count"], len(body["results"])) == (27, 25)
    assert len(client.api("GET", "/projects?page=2").json()["results"]) == 2


@pytest.mark.django_db
def test_members(client_for, coordinator, make_user, make_project, history):
    project = make_project(Status.IN_PROGRESS)
    person = make_user(full_name="Rui Demo")
    client, path = client_for(coordinator), f"/projects/{project.pk}/members"
    body = client.api("POST", path, {"user_id": person.pk}).json()
    assert body["members"] == [{"id": person.pk, "full_name": "Rui Demo"}]
    for user_id in [person.pk, project.leader_id, make_user("viewer").pk]:
        refused = client.api("POST", path, {"user_id": user_id})
        assert (refused.status_code, list(refused.json()["fields"])) == (400, ["user_id"])
    assert client.api("DELETE", f"{path}/{person.pk}").json()["members"] == []
    assert client.api("DELETE", f"{path}/{person.pk}").status_code == 404
    assert [action for action, *_ in history(project)] == [
        "project.member_added",
        "project.member_removed",
    ]


@pytest.mark.django_db
@pytest.mark.parametrize("url", ["javascript:alert(1)", "ftp://exemplo.local", "exemplo"])
def test_links_accept_only_web_addresses(client_for, coordinator, make_project, url):
    project = make_project()
    body = {"title": "Doc", "url": url}
    response = client_for(coordinator).api("POST", f"/projects/{project.pk}/links", body)
    assert (response.status_code, list(response.json()["fields"])) == (400, ["url"])


@pytest.mark.django_db
def test_links_and_history(client_for, coordinator, make_project, history):
    project = make_project()
    client, path = client_for(coordinator), f"/projects/{project.pk}/links"
    link = {"title": "Contrato", "url": "https://exemplo.local/contrato"}
    created = client.api("POST", path, link).json()["links"][0]
    assert client.api("DELETE", f"{path}/{created['id']}").json()["links"] == []
    assert history(project) == [
        ("project.link_added", "Clara Demo", {"link": link}),
        ("project.link_removed", "Clara Demo", {"link": link}),
    ]


@pytest.mark.django_db
def test_a_link_is_only_reachable_through_its_project(client_for, coordinator, make_project):
    mine, other = make_project(), make_project()
    link = ProjectLink.objects.create(
        project=other, title="Doc", url="https://exemplo.local", created_by=coordinator
    )
    response = client_for(coordinator).api("DELETE", f"/projects/{mine.pk}/links/{link.pk}")
    assert response.status_code == 404
    assert ProjectLink.objects.filter(pk=link.pk).exists()


@pytest.mark.django_db
def test_deleted_project_disappears_but_stays_in_the_database(client_for, admin, make_project):
    project = make_project()
    client = client_for(admin)
    assert client.api("DELETE", f"/projects/{project.pk}").status_code == 204
    assert client.api("GET", f"/projects/{project.pk}").status_code == 404
    assert client.api("GET", f"/projects/{project.pk}/activity").status_code == 404
    assert names(client.api("GET", "/projects")) == []
    assert Project._base_manager.filter(pk=project.pk).exists()
    assert ActivityLog.objects.filter(action="project.deleted", actor=admin).count() == 1


@pytest.mark.django_db
def test_activity_is_newest_first_with_names(client_for, coordinator, make_user, make_project):
    project = make_project()
    client, path = client_for(coordinator), f"/projects/{project.pk}"
    client.api("POST", f"{path}/publish")
    person = make_user(full_name="Rui Demo")
    client.api("POST", f"{path}/members", {"user_id": person.pk})
    first, second = client.api("GET", f"{path}/activity").json()["results"]
    assert first["action"] == "project.member_added"
    assert first["target_user"]["full_name"] == "Rui Demo"
    assert second["actor"]["full_name"] == "Clara Demo"
    assert second["changes"] == {"status": ["planning", "available"]}


@pytest.mark.django_db
def test_categories(client_for, coordinator, make_project):
    client = client_for(coordinator)
    created = client.api("POST", "/categories", {"name": "Dados"}).json()
    repeated = client.api("POST", "/categories", {"name": "dados"})
    assert repeated.json()["fields"] == {"name": ["Já existe uma categoria com este nome."]}

    project = make_project(category_id=created["id"])
    body = {"name": "Dados", "is_active": False}
    assert client.api("PUT", f"/categories/{created['id']}", body).json()["is_active"] is False
    # Quem já usa continua podendo salvar; ninguém passa a usar.
    path = f"/projects/{project.pk}"
    assert client.api("PUT", path, form_of(project, name="Novo")).status_code == 200
    form = form_of(Project(name="A", objective="B")) | {"category": created["id"]}
    assert list(client.api("POST", "/projects", form).json()["fields"]) == ["category"]
    logged = ActivityLog.objects.filter(action__startswith="category.").order_by("pk")
    assert [log.changes for log in logged] == [
        {"id": created["id"], "name": [None, "Dados"]},
        {"id": created["id"], "is_active": [True, False]},
    ]


D = datetime.date
INVALID = {
    "status desconhecido": {"status": "outro"},
    "prioridade desconhecida": {"priority": "urgente"},
    "disponível com líder": {"status": "available", "leader": True},
    "planejamento com líder": {"status": "planning", "leader": True},
    "em andamento sem líder": {"status": "in_progress", "actual_start": D(2026, 1, 1)},
    "em andamento sem início": {"status": "in_progress", "leader": True},
    "concluído sem fim": {"status": "completed", "leader": True, "actual_start": D(2026, 1, 1)},
    "fim sem concluir": {"actual_end": D(2026, 1, 1)},
    "cancelado sem motivo": {"status": "cancelled"},
    "prazo antes do início": {"planned_start": D(2026, 2, 1), "planned_end": D(2026, 1, 1)},
    "fim real antes do início": {
        "status": "completed",
        "leader": True,
        "actual_start": D(2026, 2, 1),
        "actual_end": D(2026, 1, 1),
    },
}


@pytest.mark.django_db
@pytest.mark.parametrize("values", INVALID.values(), ids=INVALID.keys())
def test_database_refuses_invalid_projects(coordinator, values):
    values = values | ({"leader": coordinator} if values.get("leader") else {})
    with pytest.raises(IntegrityError), transaction.atomic():
        Project.objects.create(name="X", objective="Y", created_by=coordinator, **values)


@pytest.mark.django_db
def test_database_refuses_repeated_members_unsafe_links_and_repeated_categories(
    coordinator, make_project
):
    project = make_project()
    member = {"project": project, "user": coordinator, "added_by": coordinator}
    ProjectMember.objects.create(**member)
    Category.objects.create(name="Dados")
    for create in [
        lambda: ProjectMember.objects.create(**member),
        lambda: Category.objects.create(name="DADOS"),
        lambda: ProjectLink.objects.create(
            project=project, title="X", url="javascript:alert(1)", created_by=coordinator
        ),
    ]:
        with pytest.raises(IntegrityError), transaction.atomic():
            create()
