"""Quem pode o quê em cada ideia (docs/02, seções 4 e 6)."""

from django.db import models

from apps.accounts.models import User
from apps.accounts.policies import Permission, has_permission

from .models import Idea

Status = Idea.Status


class IdeaAction(models.TextChoices):
    EDIT = "edit", "Editar"
    EVALUATE = "evaluate", "Colocar em avaliação"
    APPROVE = "approve", "Aprovar"
    REJECT = "reject", "Rejeitar"
    CONVERT = "convert", "Converter em projeto"
    DELETE = "delete", "Excluir"
    COMMENT = "comment", "Comentar"


A = IdeaAction

OPEN = [Status.NEW, Status.IN_REVIEW, Status.APPROVED, Status.REJECTED]
# A ideia convertida não aparece em nenhuma: vira registro histórico (RN-30).
ALLOWED_STATUSES = {
    A.EDIT: OPEN,
    A.EVALUATE: [Status.NEW, Status.APPROVED, Status.REJECTED],
    A.APPROVE: [Status.IN_REVIEW],
    A.REJECT: [Status.IN_REVIEW],
    A.CONVERT: [Status.APPROVED],  # RN-28
    A.DELETE: OPEN,
    A.COMMENT: OPEN,
}


def role_allows(actor: User, idea: Idea, action: IdeaAction) -> bool:
    if not has_permission(actor, Permission.WORK):
        return False
    if action == A.COMMENT:
        return True
    if action == A.DELETE:
        return actor.role == User.Role.ADMIN
    if action == A.EDIT and idea.author_id == actor.pk:
        return True
    return has_permission(actor, Permission.EVALUATE_IDEAS)


def status_allows(actor: User, idea: Idea, action: IdeaAction) -> bool:
    if action == A.EDIT and not has_permission(actor, Permission.EVALUATE_IDEAS):
        # Depois disso, o texto mudaria sob os olhos de quem decide (RN-26).
        return idea.status == Status.NEW
    return idea.status in ALLOWED_STATUSES[action]


def idea_actions(actor: User, idea: Idea) -> list[IdeaAction]:
    return [a for a in IdeaAction if role_allows(actor, idea, a) and status_allows(actor, idea, a)]
