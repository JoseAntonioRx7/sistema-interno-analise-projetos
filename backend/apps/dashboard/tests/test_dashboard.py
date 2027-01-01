"""Confere cada número com um conjunto de dados pequeno, em que o resultado se conta à mão."""

from datetime import timedelta

import pytest
from django.utils import timezone

from apps.activity.models import ActivityLog
from apps.ideas.models import Idea
from apps.projects.models import Project
from apps.tasks.models import Task

Status, Priority = Project.Status, Project.Priority


def day(offset: int):
    return timezone.localdate() + timedelta(days=offset)


def moment(offset: int):
    return timezone.now() + timedelta(days=offset)


@pytest.fixture
def add_tasks(coordinator):
    def add(project, *, done=0, done_at=0, due=(), assignee=None):
        common = {"project": project, "created_by": coordinator, "assignee": assignee}
        for number in range(done):
            Task.objects.create(
                title=f"Feita {number}", status="done", completed_at=moment(done_at), **common
            )
        for offset in due:
            due_date = None if offset is None else day(offset)
            Task.objects.create(title=f"Vence {offset}", due_date=due_date, **common)

    return add


@pytest.fixture
def company(make_user, make_project, add_tasks):
    """Dez projetos: sete abertos, dois concluídos e um cancelado. E um excluído."""
    lia = make_user(full_name="Lia Demo")
    rui = make_user(full_name="Rui Demo")

    def started(name, status=Status.IN_PROGRESS, leader=lia, **values):
        values.setdefault("actual_start", day(-40))
        return make_project(status, name=name, leader=leader, **values)

    portal = started("Portal", planned_end=day(-7), priority=Priority.HIGH)
    add_tasks(portal, done=8, done_at=-50, due=[-3, -1, 2, None], assignee=lia)
    fiscal = started(
        "Fiscal",
        Status.BLOCKED,
        rui,
        planned_end=day(20),
        status_reason="Falta o certificado.",
        status_changed_at=moment(-9),
    )
    add_tasks(fiscal, done=3, done_at=-10, due=[0, 7, 8])
    site = started("Site", planned_end=day(7))
    add_tasks(site, done=1, due=[-2])
    started("Migração", Status.ON_HOLD, rui, planned_end=None)
    make_project(name="Rascunho", planned_end=day(0))
    make_project(Status.AVAILABLE, name="Vistorias", priority=Priority.CRITICAL)
    make_project(Status.AVAILABLE, name="Intranet", planned_end=day(8))

    # Entregue depois do prazo original, embora dentro do prazo reprogramado.
    late = started(
        "Loja", Status.COMPLETED, baseline_end=day(-15), planned_end=day(-5), actual_end=day(-10)
    )
    add_tasks(late, done=2, done_at=-12)
    started("Folha", Status.COMPLETED, rui, baseline_end=day(-29), actual_end=day(-29))
    cancelled = make_project(Status.CANCELLED, name="Ponto", planned_end=day(-9))
    add_tasks(cancelled, due=[-4, 3])
    deleted = started("Engano", planned_end=day(-1), deleted_at=timezone.now())
    add_tasks(deleted, done=5, due=[1])
    return {"lia": lia, "rui": rui, "portal": portal, "fiscal": fiscal, "site": site}


@pytest.fixture
def read(client_for, coordinator):
    def get(query="", user=coordinator):
        response = client_for(user).api("GET", f"/dashboard{query}")
        assert response.status_code == 200, response.json()
        return response.json()

    return get


def names(projects):
    return [project["name"] for project in projects]


def test_totals(company, read):
    assert read()["totals"] == {
        "in_progress": 2,  # Portal e Site
        "available": 2,  # Vistorias e Intranet
        "on_hold": 1,  # Migração
        "blocked": 1,  # Fiscal
        "late": 1,  # Portal; o cancelado não conta
        "open_tasks": 8,  # 4 do Portal, 3 do Fiscal e 1 do Site
        "late_tasks": 3,  # 2 do Portal e 1 do Site; a que vence hoje está em dia
    }


@pytest.mark.parametrize(
    "total,query",
    {
        "in_progress": "status=in_progress",
        "available": "status=available",
        "on_hold": "status=on_hold",
        "blocked": "status=blocked",
        "late": "late=true",
    }.items(),
)
def test_each_total_matches_the_list_it_opens(company, read, client_for, coordinator, total, query):
    for leader in ["", f"&leader={company['rui'].pk}"]:
        listed = client_for(coordinator).api("GET", f"/projects?{query}{leader}").json()
        assert read(f"?{leader}")["totals"][total] == listed["count"]


def test_attention_lists_every_reason_from_most_to_least_urgent(company, read):
    attention = read()["attention"]["results"]
    assert [(p["name"], p["reasons"]) for p in attention] == [
        ("Portal", ["late"]),
        ("Fiscal", ["blocked"]),
        ("Vistorias", ["unclaimed"]),
        ("Rascunho", ["due_soon"]),  # vence hoje
        ("Site", ["due_soon"]),  # vence em exatos sete dias
    ]
    fiscal = attention[1]
    assert (fiscal["days_in_status"], fiscal["status_reason"]) == (9, "Falta o certificado.")
    assert [p["days_left"] for p in attention] == [-7, 20, None, 0, 7]


def test_a_late_and_blocked_project_shows_both_reasons(make_project, read):
    make_project(Status.BLOCKED, planned_end=day(-1))
    assert [p["reasons"] for p in read()["attention"]["results"]] == [["late", "blocked"]]


def test_pace_has_the_running_projects(company, read):
    pace = read()["pace"]["results"]
    assert names(pace) == ["Portal", "Site", "Fiscal", "Migração"]
    assert pace[0]["progress"] == {"done": 8, "total": 12, "percent": 66, "elapsed_percent": 100}
    assert pace[3]["progress"]["percent"] is None


def test_upcoming_goes_from_today_to_seven_days(company, read):
    found = [
        (item["days_left"], item["project"]["name"], item["task"] and item["task"]["title"])
        for item in read()["upcoming"]["results"]
    ]
    assert found == [
        (0, "Fiscal", "Vence 0"),
        (0, "Rascunho", None),
        (2, "Portal", "Vence 2"),
        (7, "Fiscal", "Vence 7"),
        (7, "Site", None),
    ]


@pytest.mark.parametrize(
    "days,expected",
    [
        # Site concluiu 1 tarefa hoje.
        (1, {"projects": 0, "tasks": 1, "on_time": 0, "with_deadline": 0}),
        # Loja: 10 dias atrás conta em 11 dias, com hoje, e não em 10. As 3 do Fiscal também.
        (10, {"projects": 0, "tasks": 1, "on_time": 0, "with_deadline": 0}),
        (11, {"projects": 1, "tasks": 4, "on_time": 0, "with_deadline": 1}),
        # Folha, no último dia do período, e as 2 tarefas da Loja. As do Portal têm 50 dias.
        (30, {"projects": 2, "tasks": 6, "on_time": 1, "with_deadline": 2}),
        (90, {"projects": 2, "tasks": 14, "on_time": 1, "with_deadline": 2}),
    ],
)
def test_completed_in_the_period(company, read, days, expected):
    assert read(f"?days={days}")["completed"] == expected


def test_a_project_without_original_deadline_is_not_on_time_nor_late(make_project, read):
    make_project(Status.COMPLETED, actual_start=day(-9), actual_end=day(-1))
    completed = read()["completed"]
    assert (completed["projects"], completed["with_deadline"]) == (1, 0)


def test_filters_choose_the_projects_of_every_section(company, read):
    board = read(f"?leader={company['rui'].pk}")
    assert board["totals"] == {
        "in_progress": 0,
        "available": 0,
        "on_hold": 1,
        "blocked": 1,
        "late": 0,
        "open_tasks": 3,
        "late_tasks": 0,
    }
    assert names(board["attention"]["results"]) == ["Fiscal"]
    assert names(board["pace"]["results"]) == ["Fiscal", "Migração"]
    assert {item["project"]["name"] for item in board["upcoming"]["results"]} == {"Fiscal"}
    assert board["completed"] == {"projects": 1, "tasks": 3, "on_time": 1, "with_deadline": 1}

    assert names(read("?priority=high")["pace"]["results"]) == ["Portal"]
    assert names(read("?status=on_hold")["pace"]["results"]) == ["Migração"]
    assert read("?status=completed")["completed"]["projects"] == 2


def test_recent_activity_hides_accounts_and_what_was_deleted(
    company, read, coordinator, make_project
):
    idea = {"description": "d", "problem": "p", "author": coordinator}
    kept = Idea.objects.create(title="Agenda", **idea)
    gone = Idea.objects.create(title="Repetida", deleted_at=timezone.now(), **idea)
    deleted = make_project(deleted_at=timezone.now())

    def log(action, **target):
        return ActivityLog.objects.create(actor=coordinator, action=action, **target).pk

    blocked = log("project.blocked", project=company["fiscal"])
    log("user.invited", target_user=company["lia"])
    log("category.created")
    created = log("idea.created", idea=kept)
    log("idea.deleted", idea=gone)
    log("project.deleted", project=deleted)

    activity = read()["activity"]
    assert [entry["id"] for entry in activity] == [created, blocked]
    assert activity[0]["project"] is None
    assert activity[1]["project"] == {"id": company["fiscal"].pk, "name": "Fiscal"}

    # Com filtro, só o que é dos projetos escolhidos.
    assert [e["id"] for e in read(f"?leader={company['rui'].pk}")["activity"]] == [blocked]


def test_recent_activity_is_short(company, read, coordinator):
    for _ in range(8):
        ActivityLog.objects.create(
            actor=coordinator, action="project.updated", project=company["portal"]
        )
    assert len(read()["activity"]) == 6


@pytest.mark.parametrize("role", ["admin", "coordinator", "member", "viewer"])
def test_everyone_reads_but_only_who_can_claim_is_offered_to(company, read, make_user, role):
    board = read(user=make_user(role))
    vistorias = next(p for p in board["attention"]["results"] if p["name"] == "Vistorias")
    assert ("claim" in vistorias["allowed_actions"]) is (role != "viewer")


def test_it_requires_login(api, db):
    assert api.api("GET", "/dashboard").status_code == 401


@pytest.mark.parametrize("query", ["days=0", "days=400", "status=outro", "leader=x"])
def test_invalid_filters_are_refused(read, client_for, coordinator, query):
    assert client_for(coordinator).api("GET", f"/dashboard?{query}").status_code == 400


def test_an_empty_system_has_zeros_and_empty_lists(read):
    board = read()
    assert set(board["totals"].values()) == {0}
    assert set(board["completed"].values()) == {0}
    assert board["activity"] == []
    for name in ["attention", "pace", "upcoming"]:
        assert board[name] == {"count": 0, "results": []}


def test_long_lists_are_cut_but_say_how_many_there_are(make_project, coordinator, read):
    for _ in range(21):
        make_project(Status.BLOCKED, leader=coordinator, planned_end=day(3))
    board = read()
    for name in ["attention", "pace", "upcoming"]:
        assert (board[name]["count"], len(board[name]["results"])) == (21, 20)


def test_the_number_of_queries_does_not_grow_with_the_data(
    company, client_for, coordinator, make_project, add_tasks, django_assert_num_queries
):
    client = client_for(coordinator)
    for _ in range(5):
        add_tasks(make_project(Status.BLOCKED, planned_end=day(1)), done=1, due=[1, 2])
    with django_assert_num_queries(8):
        client.api("GET", "/dashboard")
