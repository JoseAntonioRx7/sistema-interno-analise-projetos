import pytest
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.activity.models import ActivityLog
from apps.comments.models import Comment
from apps.ideas.models import Idea
from apps.projects.models import Category, Project
from tests.concurrency import at_the_same_time

Status = Idea.Status


@pytest.fixture
def idea_history():
    def read(idea):
        logs = ActivityLog.objects.filter(idea=idea).order_by("pk")
        return [(log.action, log.actor.full_name, log.changes) for log in logs]

    return read


@pytest.mark.django_db
def test_three_fields_are_enough_to_register(client_for, make_user, form, idea_history):
    author = make_user(full_name="Rui Demo")
    client = client_for(author)
    response = client.api("POST", "/ideas", form(title=" Agenda única "))
    body = response.json()
    assert (response.status_code, body["title"], body["status"]) == (201, "Agenda única", "new")
    assert (body["potential"], body["evaluated_by"], body["project"]) == (None, None, None)
    assert idea_history(body["id"]) == [("idea.created", "Rui Demo", {})]

    blank = form(title=" ", description="", problem="")
    refused = client.api("POST", "/ideas", blank)
    assert refused.status_code == 400
    assert set(refused.json()["fields"]) == {"title", "description", "problem"}


@pytest.mark.django_db
def test_editing_records_what_changed_and_refuses_old_data(
    client_for, make_idea, form, category, idea_history
):
    idea = make_idea()
    client = client_for(idea.author)
    path = f"/ideas/{idea.pk}"
    body = client.api("PUT", path, form(idea, title="Outra", category=category.pk)).json()
    assert (body["title"], body["category"]["name"], body["version"]) == ("Outra", "Produto", 2)

    stale = client.api("PUT", path, form(idea, title="Por cima"))
    assert (stale.status_code, stale.json()["code"]) == (409, "stale_version")
    # Salvar sem mudar nada não cria versão nem registro.
    idea.refresh_from_db()
    same = client.api("PUT", path, form(idea, category=category.pk)).json()
    assert same["version"] == 2
    changes = {"title": ["Ideia Demo", "Outra"], "category": [None, "Produto"]}
    assert idea_history(idea) == [("idea.updated", "Autora Demo", changes)]


@pytest.mark.django_db
def test_a_disabled_category_cannot_be_chosen(client_for, make_user, form):
    old = Category.objects.create(name="Antiga", is_active=False)
    refused = client_for(make_user()).api("POST", "/ideas", form(category=old.pk))
    assert (refused.status_code, list(refused.json()["fields"])) == (400, ["category"])


@pytest.mark.django_db
def test_evaluation_can_be_redone(client_for, coordinator, make_idea, idea_history):
    idea = make_idea()
    client = client_for(coordinator)

    def run(action, body=None):
        return client.api("POST", f"/ideas/{idea.pk}/{action}", body)

    assert run("evaluate").json()["status"] == "in_review"
    assert list(run("reject", {"reason": " "}).json()["fields"]) == ["reason"]
    rejected = run("reject", {"reason": " Já existe. "}).json()
    assert (rejected["status"], rejected["decision_reason"]) == ("rejected", "Já existe.")
    assert (rejected["evaluated_by"]["full_name"], bool(rejected["evaluated_at"])) == (
        "Clara Demo",
        True,
    )

    # A decisão anterior sai da ideia, mas continua no histórico.
    again = run("evaluate").json()
    assert (again["decision_reason"], again["evaluated_by"], again["evaluated_at"]) == (
        "",
        None,
        None,
    )
    assert list(run("approve", {}).json()["fields"]) == ["potential"]
    approved = run("approve", {"potential": "high"}).json()
    assert (approved["status"], approved["potential"]) == ("approved", "high")
    assert run("evaluate").json()["potential"] == "high"

    steps = [
        ("idea.evaluation_started", {"status": ["new", "in_review"]}),
        ("idea.rejected", {"status": ["in_review", "rejected"], "reason": "Já existe."}),
        ("idea.evaluation_started", {"status": ["rejected", "in_review"]}),
        ("idea.approved", {"status": ["in_review", "approved"], "potential": ["", "high"]}),
        ("idea.evaluation_started", {"status": ["approved", "in_review"]}),
    ]
    assert idea_history(idea) == [(action, "Clara Demo", changes) for action, changes in steps]


ACTIONS = {
    "evaluate": {Status.NEW, Status.APPROVED, Status.REJECTED},
    "approve": {Status.IN_REVIEW},
    "reject": {Status.IN_REVIEW},
    "convert": {Status.APPROVED},
}


@pytest.mark.django_db
@pytest.mark.parametrize("action", ACTIONS)
@pytest.mark.parametrize("status", Status)
def test_actions_outside_the_diagram_are_refused(
    client_for, admin, make_idea, project_form, action, status
):
    idea = make_idea(status)
    bodies = {
        "approve": {"potential": "low"},
        "reject": {"reason": "Não."},
        "convert": project_form(idea),
    }
    response = client_for(admin).api("POST", f"/ideas/{idea.pk}/{action}", bodies.get(action))
    if status in ACTIONS[action]:
        assert response.status_code == 200
        return
    assert (response.status_code, response.json()["code"]) == (409, "invalid_transition")
    idea.refresh_from_db()
    assert idea.status == status
    assert not Project.objects.exists()


@pytest.mark.django_db
def test_converting_creates_the_reviewed_project(
    client_for, coordinator, make_idea, project_form, category, idea_history, history
):
    idea = make_idea(Status.APPROVED)
    client = client_for(coordinator)
    values = project_form(idea, name="Agenda de visitas", category=category.pk, priority="high")
    body = client.api("POST", f"/ideas/{idea.pk}/convert", values).json()
    assert body["status"] == "converted"
    assert body["project"]["name"] == "Agenda de visitas"
    assert body["allowed_actions"] == []

    project = client.api("GET", f"/projects/{body['project']['id']}").json()
    assert (project["status"], project["leader"], project["priority"]) == ("planning", None, "high")
    assert project["source_idea"] == {"id": idea.pk, "title": "Ideia Demo"}
    # Um registro só, visível no histórico dos dois.
    entry = ("idea.converted", "Clara Demo", {"status": ["approved", "converted"]})
    assert idea_history(idea) == history(project["id"]) == [entry]
    [shown] = client.api("GET", f"/projects/{project['id']}/activity").json()["results"]
    assert shown["idea"] == {"id": idea.pk, "title": "Ideia Demo"}


@pytest.mark.django_db
def test_a_converted_idea_never_changes_again(client_for, admin, make_idea, project_form, form):
    idea = make_idea(Status.APPROVED)
    comment = Comment.objects.create(idea=idea, author=admin, body="Oi.")
    client = client_for(admin)
    path = f"/ideas/{idea.pk}"
    converted = client.api("POST", f"{path}/convert", project_form(idea)).json()
    calls = [
        client.api("PUT", path, form(idea, title="Outro")),
        client.api("DELETE", path),
        client.api("POST", f"{path}/comments", {"body": "Mais."}),
        client.api("PUT", f"{path}/comments/{comment.pk}", {"body": "Outro."}),
        client.api("DELETE", f"{path}/comments/{comment.pk}"),
    ]
    assert [call.status_code for call in calls] == [409] * 5

    project = converted["project"]["id"]
    values = project_form(idea, name="Outro nome", version=1)
    assert client.api("PUT", f"/projects/{project}", values).status_code == 200
    after = client.api("GET", path).json()
    assert (after["title"], after["project"]["name"]) == ("Ideia Demo", "Outro nome")
    assert after["comments"][0]["allowed_actions"] == []

    # Excluir o projeto não devolve a ideia: ela já gerou o seu.
    assert client.api("DELETE", f"/projects/{project}").status_code == 204
    after = client.api("GET", path).json()
    assert (after["status"], after["project"]) == ("converted", None)


@pytest.mark.django_db
def test_an_invalid_project_leaves_the_idea_approved(
    client_for, coordinator, make_idea, project_form, idea_history
):
    idea = make_idea(Status.APPROVED)
    path = f"/ideas/{idea.pk}/convert"
    client = client_for(coordinator)
    dates = {"planned_start": "2030-02-01", "planned_end": "2030-01-01"}
    refused = client.api("POST", path, project_form(idea, **dates))
    assert (refused.status_code, list(refused.json()["fields"])) == (400, ["planned_end"])

    # A ideia mudou depois de preencher o formulário: quem converte precisa ver o texto novo.
    stale = client.api("POST", path, project_form(idea, version=idea.version - 1))
    assert (stale.status_code, stale.json()["code"]) == (409, "stale_version")
    idea.refresh_from_db()
    assert (idea.status, Project.objects.count(), idea_history(idea)) == ("approved", 0, [])


@pytest.mark.django_db
@pytest.mark.parametrize("broken", ["apps.ideas.services.record", "apps.ideas.models.Idea.save"])
def test_a_failure_halfway_leaves_nothing_behind(
    client_for, coordinator, make_idea, project_form, idea_history, monkeypatch, broken
):
    """Falha depois de o projeto já ter sido gravado (RN-29)."""
    idea = make_idea(Status.APPROVED)
    client = client_for(coordinator)
    client.raise_request_exception = False
    path = f"/ideas/{idea.pk}/convert"
    created = []

    def fail(*args, **kwargs):
        created.append(Project.objects.count())
        raise RuntimeError("falha simulada")

    with monkeypatch.context() as patch:
        patch.setattr(broken, fail)
        assert client.api("POST", path, project_form(idea)).status_code == 500
    assert created == [1]  # Prova que a falha veio depois da criação.
    idea.refresh_from_db()
    assert (idea.status, Project.objects.count(), idea_history(idea)) == ("approved", 0, [])
    assert client.api("POST", path, project_form(idea)).status_code == 200


@pytest.mark.django_db(transaction=True)
def test_simultaneous_conversions_create_one_project(
    client_for, make_user, make_idea, project_form
):
    idea = make_idea(Status.APPROVED)
    clients = [client_for(make_user("coordinator")) for _ in range(10)]
    values = project_form(idea)
    responses = at_the_same_time(
        [lambda c=c: c.api("POST", f"/ideas/{idea.pk}/convert", values) for c in clients]
    )
    codes = [response.status_code for response in responses]
    assert (codes.count(200), codes.count(409)) == (1, 9)
    assert {r.json()["code"] for r in responses if r.status_code == 409} == {"invalid_transition"}
    assert Project.objects.count() == 1
    assert ActivityLog.objects.filter(idea=idea, action="idea.converted").count() == 1


@pytest.mark.django_db(transaction=True)
@pytest.mark.parametrize("attempt", range(5))  # A ordem de chegada varia a cada vez.
def test_deciding_converting_and_editing_together_stays_consistent(
    client_for, make_user, make_idea, project_form, form, attempt
):
    idea = make_idea(Status.APPROVED)
    convert, evaluate, edit = (client_for(make_user("coordinator")) for _ in range(3))
    path = f"/ideas/{idea.pk}"
    responses = at_the_same_time(
        [
            lambda: convert.api("POST", f"{path}/convert", project_form(idea)),
            lambda: evaluate.api("POST", f"{path}/evaluate"),
            lambda: edit.api("PUT", path, form(idea, title="Editada")),
        ]
    )
    codes = [response.status_code for response in responses]
    assert set(codes) <= {200, 409}
    converted = codes[0] == 200
    # Reavaliada ou editada antes, a ideia não é mais a que preencheu o formulário.
    assert not (converted and 200 in codes[1:])
    idea.refresh_from_db()
    assert (idea.status == Status.CONVERTED) == converted
    assert Project.objects.filter(source_idea=idea).count() == converted


@pytest.mark.django_db
def test_the_list_searches_and_filters(client_for, make_user, make_idea):
    ana = make_user(full_name="Ana Conceição")
    first = make_idea(title="Relatório de visitas")
    second = make_idea(Status.REJECTED, title="Aplicativo de ponto", author=ana)
    make_idea(title="Excluída", deleted_at=timezone.now())
    client = client_for(ana)

    def ids(query=""):
        return [idea["id"] for idea in client.api("GET", f"/ideas{query}").json()["results"]]

    assert ids() == [second.pk, first.pk]
    assert ids("?status=new") == [first.pk]
    assert ids("?search=relatorio") == ids("?search=autora") == [first.pk]
    assert ids("?search=conceicao&status=rejected") == [second.pk]
    assert client.api("GET", "/ideas?status=outro").status_code == 400


@pytest.mark.django_db
def test_a_deleted_idea_disappears_but_stays_in_the_database(client_for, admin, make_idea):
    idea = make_idea()
    client = client_for(admin)
    assert client.api("DELETE", f"/ideas/{idea.pk}").status_code == 204
    for path in ["", "/activity"]:
        assert client.api("GET", f"/ideas/{idea.pk}{path}").status_code == 404
    assert Idea._base_manager.get(pk=idea.pk).deleted_at
    assert ActivityLog.objects.filter(idea=idea, action="idea.deleted").count() == 1


@pytest.mark.django_db
def test_comments_belong_to_their_idea(client_for, make_user, make_idea, idea_history):
    idea, other = make_idea(), make_idea()
    person = make_user(full_name="Rui Demo")
    client = client_for(person)
    path = f"/ideas/{idea.pk}/comments"
    [comment] = client.api("POST", path, {"body": " Boa. "}).json()["comments"]
    assert (comment["body"], comment["allowed_actions"]) == ("Boa.", ["edit", "delete"])

    wrong = client.api("PUT", f"/ideas/{other.pk}/comments/{comment['id']}", {"body": "Oi."})
    assert wrong.status_code == 404
    edited = client.api("PUT", f"{path}/{comment['id']}", {"body": "Ótima."}).json()
    assert edited["comments"][0]["body"] == "Ótima."
    assert client.api("DELETE", f"{path}/{comment['id']}").json()["comments"] == []
    assert client.api("DELETE", f"{path}/{comment['id']}").status_code == 404
    # O texto não vai para o histórico.
    assert idea_history(idea) == [
        ("idea.commented", "Rui Demo", {}),
        ("idea.comment_edited", "Rui Demo", {}),
        ("idea.comment_deleted", "Rui Demo", {}),
    ]


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("status", "values"),
    [
        ("outro", {}),
        (Status.NEW, {"potential": "outro"}),
        (Status.NEW, {"evaluated_at": timezone.now()}),
        (Status.APPROVED, {"evaluated_by": None}),
        (Status.REJECTED, {"evaluated_at": None}),
        (Status.APPROVED, {"potential": ""}),
        (Status.REJECTED, {"decision_reason": ""}),
        (Status.APPROVED, {"decision_reason": "Sobrou."}),
    ],
)
def test_database_refuses_what_the_service_should_prevent(make_idea, status, values):
    with pytest.raises(IntegrityError), transaction.atomic():
        make_idea(status, **values)


@pytest.mark.django_db
def test_database_allows_one_project_per_idea_and_one_target_per_comment(
    make_idea, make_project, admin
):
    idea = make_idea(Status.CONVERTED)
    project = make_project(source_idea=idea)
    with pytest.raises(IntegrityError), transaction.atomic():
        make_project(source_idea=idea)
    task = project.tasks.create(title="Tarefa", created_by=admin)
    for target in [{}, {"idea": idea, "task": task}]:
        with pytest.raises(IntegrityError), transaction.atomic():
            Comment.objects.create(author=admin, body="Oi.", **target)


@pytest.mark.django_db
def test_reading_uses_a_fixed_number_of_queries(
    client_for, coordinator, make_user, make_idea, django_assert_max_num_queries
):
    ideas = [make_idea() for _ in range(15)]
    for _ in range(15):
        Comment.objects.create(idea=ideas[0], author=make_user(), body="Oi.")
    client = client_for(coordinator)
    for path in ["/ideas", f"/ideas/{ideas[0].pk}"]:
        with django_assert_max_num_queries(6):
            assert client.api("GET", path).status_code == 200
