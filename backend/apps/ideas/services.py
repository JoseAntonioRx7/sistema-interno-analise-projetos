"""Toda alteração em ideias passa por aqui, com a ideia travada."""

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.accounts.policies import Permission, has_permission
from apps.activity.models import ActivityLog
from apps.activity.services import record
from apps.comments import services as comments
from apps.core.changes import apply_changes, refuse_stale
from apps.core.errors import DomainError
from apps.projects.services import build_project

from . import policies
from .models import Idea
from .policies import IdeaAction

Action = ActivityLog.Action
Status = Idea.Status

EDITABLE = [
    "title",
    "description",
    "problem",
    "proposed_solution",
    "expected_benefits",
    "category",
]


def _lock_idea(actor: User, idea_id: int, action: IdeaAction) -> Idea:
    """Coloca em fila as alterações da mesma ideia e só então confere se a ação cabe."""
    idea = Idea.objects.select_for_update().get(pk=idea_id)
    if not policies.role_allows(actor, idea, action):
        raise PermissionDenied
    if not policies.status_allows(actor, idea, action):
        raise DomainError(
            "invalid_transition",
            f"Esta ideia está com o status “{idea.get_status_display()}”, "
            "que não permite esta ação. Recarregue a página.",
        )
    return idea


def _apply(idea: Idea, values: dict) -> dict:
    changes = apply_changes(idea, EDITABLE, values)
    if "category" in changes and idea.category and not idea.category.is_active:
        raise ValidationError({"category": "Esta categoria está desativada. Escolha outra."})
    return changes


@transaction.atomic
def create_idea(*, actor: User, **values) -> Idea:
    if not has_permission(actor, Permission.WORK):
        raise PermissionDenied
    idea = Idea(author=actor)
    _apply(idea, values)
    idea.full_clean()
    idea.save()
    record(Action.IDEA_CREATED, actor=actor, idea=idea)
    return idea


@transaction.atomic
def update_idea(*, actor: User, idea_id: int, version: int, **values) -> Idea:
    idea = _lock_idea(actor, idea_id, IdeaAction.EDIT)
    refuse_stale(idea, version, "esta ideia")
    changes = _apply(idea, values)
    if changes:
        idea.version += 1
        idea.full_clean()
        idea.save()
        record(Action.IDEA_UPDATED, actor=actor, idea=idea, changes=changes)
    return idea


def _move(idea: Idea, new: Status) -> dict:
    changes = {"status": [idea.status, new]}
    idea.status = new
    return changes


def _decide(actor: User, idea: Idea, new: Status) -> dict:
    idea.evaluated_by = actor
    idea.evaluated_at = timezone.now()
    return _move(idea, new)


@transaction.atomic
def evaluate_idea(*, actor: User, idea_id: int) -> Idea:
    """Começa ou refaz a avaliação. A decisão anterior sai da ideia e fica no histórico."""
    idea = _lock_idea(actor, idea_id, IdeaAction.EVALUATE)
    changes = _move(idea, Status.IN_REVIEW)
    idea.evaluated_by = idea.evaluated_at = None
    idea.decision_reason = ""
    idea.save()
    record(Action.IDEA_EVALUATION_STARTED, actor=actor, idea=idea, changes=changes)
    return idea


@transaction.atomic
def approve_idea(*, actor: User, idea_id: int, potential: Idea.Potential) -> Idea:
    idea = _lock_idea(actor, idea_id, IdeaAction.APPROVE)
    changes = _decide(actor, idea, Status.APPROVED)
    if idea.potential != potential:
        changes["potential"] = [idea.potential, potential]
        idea.potential = potential
    idea.save()
    record(Action.IDEA_APPROVED, actor=actor, idea=idea, changes=changes)
    return idea


@transaction.atomic
def reject_idea(*, actor: User, idea_id: int, reason: str) -> Idea:
    idea = _lock_idea(actor, idea_id, IdeaAction.REJECT)
    reason = reason.strip()
    if not reason:  # RN-27
        raise ValidationError({"reason": "Informe a justificativa."})
    changes = _decide(actor, idea, Status.REJECTED) | {"reason": reason}
    idea.decision_reason = reason
    idea.save()
    record(Action.IDEA_REJECTED, actor=actor, idea=idea, changes=changes)
    return idea


@transaction.atomic
def convert_idea(*, actor: User, idea_id: int, version: int, **values) -> Idea:
    """Projeto, status da ideia e histórico: ou tudo é gravado, ou nada (RN-29).

    A trava põe duas conversões em fila, e a segunda encontra a ideia já convertida (RN-28).
    """
    idea = _lock_idea(actor, idea_id, IdeaAction.CONVERT)
    refuse_stale(idea, version, "esta ideia")
    project = build_project(actor=actor, values=values, source_idea=idea)
    changes = _move(idea, Status.CONVERTED)
    idea.save()
    # Um registro só, que aparece no histórico dos dois.
    record(Action.IDEA_CONVERTED, actor=actor, idea=idea, project=project, changes=changes)
    return idea


@transaction.atomic
def delete_idea(*, actor: User, idea_id: int) -> None:
    """Para registros feitos por engano, como nos projetos (RN-12)."""
    idea = _lock_idea(actor, idea_id, IdeaAction.DELETE)
    idea.deleted_at = timezone.now()
    idea.save(update_fields=["deleted_at"])
    record(Action.IDEA_DELETED, actor=actor, idea=idea)


@transaction.atomic
def add_comment(*, actor: User, idea_id: int, body: str) -> Idea:
    idea = _lock_idea(actor, idea_id, IdeaAction.COMMENT)
    comments.add(idea.comments, author=actor, body=body)
    record(Action.IDEA_COMMENTED, actor=actor, idea=idea)
    return idea


@transaction.atomic
def edit_comment(*, actor: User, idea_id: int, comment_id: int, body: str) -> Idea:
    idea = _lock_idea(actor, idea_id, IdeaAction.COMMENT)
    if comments.edit(idea.comments, actor=actor, comment_id=comment_id, body=body):
        record(Action.IDEA_COMMENT_EDITED, actor=actor, idea=idea)
    return idea


@transaction.atomic
def delete_comment(*, actor: User, idea_id: int, comment_id: int) -> Idea:
    idea = _lock_idea(actor, idea_id, IdeaAction.COMMENT)
    comment = comments.delete(idea.comments, actor=actor, comment_id=comment_id)
    record(Action.IDEA_COMMENT_DELETED, actor=actor, idea=idea, target_user=comment.author)
    return idea
