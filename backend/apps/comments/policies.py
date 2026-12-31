from django.db import models

from apps.accounts.models import User

from .models import Comment


class CommentAction(models.TextChoices):
    EDIT = "edit", "Editar"
    DELETE = "delete", "Excluir"


def comment_actions(actor: User, comment: Comment, *, can_comment: bool) -> list[CommentAction]:
    """`can_comment` vem da tarefa ou da ideia: encerrada, os comentários também ficam fixos."""
    if not can_comment:
        return []
    if comment.author_id == actor.pk:
        return list(CommentAction)
    return [CommentAction.DELETE] if actor.role == User.Role.ADMIN else []
