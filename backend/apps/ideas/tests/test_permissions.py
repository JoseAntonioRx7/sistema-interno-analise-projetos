import pytest

from apps.comments.models import Comment
from apps.ideas.models import Idea

Status = Idea.Status

EVERYONE = {"admin", "coordinator", "author", "member", "viewer"}
WORKERS = EVERYONE - {"viewer"}
COORDINATION = {"admin", "coordinator"}
COMMENT = {"body": "Combinado."}

# Matriz de docs/02, seção 6. O status é o que permite a ação; os demais estão em test_ideas.
ROUTES = [
    (Status.NEW, "GET", "/ideas", None, 200, EVERYONE),
    (Status.NEW, "GET", "/ideas/{idea}", None, 200, EVERYONE),
    (Status.NEW, "GET", "/ideas/{idea}/activity", None, 200, EVERYONE),
    (Status.NEW, "POST", "/ideas", "new", 201, WORKERS),
    (Status.NEW, "PUT", "/ideas/{idea}", "edit", 200, COORDINATION | {"author"}),
    (Status.IN_REVIEW, "PUT", "/ideas/{idea}", "edit", 200, COORDINATION),
    (Status.NEW, "POST", "/ideas/{idea}/evaluate", None, 200, COORDINATION),
    (
        Status.IN_REVIEW,
        "POST",
        "/ideas/{idea}/approve",
        {"potential": "high"},
        200,
        COORDINATION,
    ),
    (Status.IN_REVIEW, "POST", "/ideas/{idea}/reject", {"reason": "Não."}, 200, COORDINATION),
    (Status.APPROVED, "POST", "/ideas/{idea}/convert", "convert", 200, COORDINATION),
    (Status.NEW, "DELETE", "/ideas/{idea}", None, 204, {"admin"}),
    (Status.NEW, "POST", "/ideas/{idea}/comments", COMMENT, 201, WORKERS),
    (Status.NEW, "PUT", "/ideas/{idea}/comments/{comment}", COMMENT, 200, {"member"}),
    (Status.NEW, "DELETE", "/ideas/{idea}/comments/{comment}", None, 200, {"member", "admin"}),
]


@pytest.fixture
def people(make_user):
    roles = {"author": "member"}
    return {who: make_user(roles.get(who, who)) for who in sorted(EVERYONE)}


@pytest.mark.django_db
@pytest.mark.parametrize(("status", "method", "path", "body", "success", "allowed"), ROUTES)
@pytest.mark.parametrize("who", [*sorted(EVERYONE), None])
def test_idea_matrix(
    api,
    client_for,
    people,
    make_idea,
    form,
    project_form,
    who,
    status,
    method,
    path,
    body,
    success,
    allowed,
):
    idea = make_idea(status, author=people["author"])
    comment = Comment.objects.create(idea=idea, author=people["member"], body="Oi.")
    bodies = {
        "new": form,
        "edit": lambda: form(idea, title="Outro nome"),
        "convert": lambda: project_form(idea),
    }
    body = bodies[body]() if isinstance(body, str) else body
    client = client_for(people[who]) if who else api
    response = client.api(method, path.format(idea=idea.pk, comment=comment.pk), body)
    expected = success if who in allowed else 403 if who else 401
    if (who, status, method) == ("author", Status.IN_REVIEW, "PUT"):
        expected = 409  # Até agora há pouco ela podia editar: a resposta diz o que mudou.
    assert response.status_code == expected, response.content


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("status", "author", "coordinator_can"),
    [
        (Status.NEW, ["edit", "comment"], ["edit", "evaluate", "comment"]),
        (Status.IN_REVIEW, ["comment"], ["edit", "approve", "reject", "comment"]),
        (Status.APPROVED, ["comment"], ["edit", "evaluate", "convert", "comment"]),
        (Status.REJECTED, ["comment"], ["edit", "evaluate", "comment"]),
        (Status.CONVERTED, [], []),
    ],
)
def test_the_api_lists_what_each_person_can_do(
    client_for, coordinator, make_idea, status, author, coordinator_can
):
    idea = make_idea(status)

    def actions(user):
        return client_for(user).api("GET", f"/ideas/{idea.pk}").json()["allowed_actions"]

    assert actions(idea.author) == author
    assert actions(coordinator) == coordinator_can


@pytest.mark.django_db
def test_an_author_who_became_a_viewer_only_reads(client_for, make_user, make_idea, form):
    viewer = make_user("viewer")
    idea = make_idea(author=viewer)
    client = client_for(viewer)
    assert client.api("GET", f"/ideas/{idea.pk}").json()["allowed_actions"] == []
    assert client.api("PUT", f"/ideas/{idea.pk}", form(idea)).status_code == 403
