"""Escrita dos comentários. Quem chama já travou a tarefa ou a ideia e registra o histórico.

O texto nunca vai para o histórico: lá, sobreviveria à exclusão.
"""

from django.core.exceptions import PermissionDenied, ValidationError
from django.db.models import QuerySet
from django.utils import timezone

from apps.accounts.models import User
from apps.core.errors import DomainError

from .models import Comment
from .policies import CommentAction, comment_actions


def _clean(body: str) -> str:
    body = body.strip()
    if not body:
        raise ValidationError({"body": "Escreva o comentário."})
    return body


def add(comments: QuerySet[Comment], *, author: User, body: str) -> Comment:
    return comments.create(author=author, body=_clean(body))


def _get(comments: QuerySet[Comment], comment_id: int, actor: User, action: CommentAction):
    comment = comments.select_related("author").filter(pk=comment_id).first()
    if comment is None:
        raise DomainError("not_found", "Este comentário foi excluído.", status=404)
    if action not in comment_actions(actor, comment, can_comment=True):
        raise PermissionDenied
    return comment


def edit(comments: QuerySet[Comment], *, actor: User, comment_id: int, body: str) -> bool:
    """Diz se o texto mudou."""
    comment = _get(comments, comment_id, actor, CommentAction.EDIT)
    body = _clean(body)
    if body == comment.body:
        return False
    comment.body = body
    comment.edited_at = timezone.now()
    comment.save(update_fields=["body", "edited_at"])
    return True


def delete(comments: QuerySet[Comment], *, actor: User, comment_id: int) -> Comment:
    comment = _get(comments, comment_id, actor, CommentAction.DELETE)
    comment.deleted_at = timezone.now()
    comment.save(update_fields=["deleted_at"])
    return comment
