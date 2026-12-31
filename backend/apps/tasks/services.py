"""Toda alteração em tarefas e comentários passa por aqui.

Cada uma trava antes o projeto da tarefa. Assim, criar uma tarefa não escapa de uma
conclusão em curso, e a ordem das travas continua sendo projeto e depois conta.
"""

from datetime import date

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.db.models import F
from django.utils import timezone

from apps.accounts.models import User
from apps.activity.models import ActivityLog
from apps.activity.services import record
from apps.core.errors import DomainError
from apps.projects.models import Project, ProjectMember

from . import policies, selectors
from .models import Comment, Task
from .policies import CommentAction, TaskAction

Action = ActivityLog.Action
Status = Task.Status

EDITABLE = ["title", "description", "priority", "start_date", "due_date"]


def _lock_project(project_id: int) -> Project:
    return Project.objects.select_for_update().get(pk=project_id)


def _is_member(actor: User, project: Project) -> bool:
    return ProjectMember.objects.filter(project=project, user=actor).exists()


def _refuse_if_closed(project: Project) -> None:
    if project.is_closed:
        raise DomainError(
            "project_closed",
            f"O projeto está com o status “{project.get_status_display()}” e ficou só para "
            "consulta. Recarregue a página.",
        )


def _lock_task(actor: User, task_id: int, action: TaskAction) -> Task:
    project_id = Task.objects.values_list("project_id", flat=True).get(pk=task_id)
    project = _lock_project(project_id)
    # Lida só depois da trava: outra pessoa pode ter mudado a tarefa durante a espera.
    task = Task.objects.filter(pk=task_id).first()
    if task is None:
        raise DomainError("not_found", "Esta tarefa foi excluída.", status=404)
    task.project = project
    if policies.has_permission(actor, policies.Permission.WORK):
        _refuse_if_closed(project)
    if action not in policies.task_actions(actor, task, member=_is_member(actor, project)):
        if action == TaskAction.TAKE and task.assignee_id:
            raise DomainError(
                "task_already_taken", f"Esta tarefa já está com {task.assignee.full_name}."
            )
        raise PermissionDenied
    return task


def _participant(project: Project, user_id: int) -> User | None:
    # A trava espera uma desativação em curso. `no_key` não disputa com quem só referencia a conta.
    people = selectors.participants(project).select_for_update(no_key=True)
    return people.filter(pk=user_id).first()


def _choose_assignee(actor: User, project: Project, user_id: int | None) -> User | None:
    if user_id is None:
        return None
    if user_id != actor.pk and not policies.manages(actor, project):
        raise PermissionDenied
    user = _participant(project, user_id)
    if user is None:
        raise ValidationError(
            {"assignee_id": "Escolha quem lidera ou colabora no projeto e está com a conta ativa."}
        )
    return user


def _loggable(value):
    return value.isoformat() if isinstance(value, date) else value


def _apply(task: Task, values: dict) -> dict:
    """Aplica os valores e devolve o que mudou, no formato do histórico."""
    changes = {}
    for name in EDITABLE:
        old, new = getattr(task, name), values[name]
        if old != new:
            changes[name] = [_loggable(old), _loggable(new)]
            setattr(task, name, new)
    if task.start_date and task.due_date and task.due_date < task.start_date:
        raise ValidationError({"due_date": "O prazo não pode ser anterior ao início previsto."})
    return changes


def _log(action: Action, actor: User, task: Task, *, person: User | None = None, changes=None):
    record(
        action, actor=actor, project=task.project, task=task, target_user=person, changes=changes
    )


@transaction.atomic
def create_task(*, actor: User, project_id: int, assignee_id: int | None, **values) -> Task:
    project = _lock_project(project_id)
    if policies.has_permission(actor, policies.Permission.WORK):
        _refuse_if_closed(project)
    if not policies.can_create(actor, project, member=_is_member(actor, project)):
        raise PermissionDenied
    task = Task(project=project, created_by=actor)
    _apply(task, values)
    task.assignee = _choose_assignee(actor, project, assignee_id)
    task.full_clean()
    task.save()
    _log(Action.TASK_CREATED, actor, task, person=task.assignee)
    return task


@transaction.atomic
def update_task(
    *, actor: User, task_id: int, version: int, assignee_id: int | None, **values
) -> Task:
    task = _lock_task(actor, task_id, TaskAction.EDIT)
    if task.version != version:
        raise DomainError(
            "stale_version",
            "Outra pessoa alterou esta tarefa enquanto você editava. "
            "Copie o que escreveu, recarregue a página e tente de novo.",
        )
    changes = _apply(task, values)
    person = None
    if assignee_id != task.assignee_id:
        member = _is_member(actor, task.project)
        if TaskAction.ASSIGN not in policies.task_actions(actor, task, member=member):
            raise PermissionDenied
        person = _choose_assignee(actor, task.project, assignee_id)
        changes["assignee"] = [task.assignee_id, assignee_id]
        task.assignee = person
    if not changes:
        return task
    task.version += 1
    task.full_clean()
    task.save()
    _log(Action.TASK_UPDATED, actor, task, person=person, changes=changes)
    return task


@transaction.atomic
def take_task(*, actor: User, task_id: int) -> Task:
    """Assumir uma tarefa sem responsável. Se duas pessoas tentam, a trava deixa passar uma."""
    task = _lock_task(actor, task_id, TaskAction.TAKE)
    if _participant(task.project, actor.pk) is None:
        raise PermissionDenied
    task.assignee = actor
    task.version += 1
    task.save()
    _log(Action.TASK_TAKEN, actor, task)
    return task


@transaction.atomic
def move_task(*, actor: User, task_id: int, status: Status) -> Task:
    """Qualquer status leva a qualquer outro. Concluir grava a data; reabrir a apaga (RN-21)."""
    task = _lock_task(actor, task_id, TaskAction.MOVE)
    old = task.status
    if status == old:
        return task
    changes = {"status": [old, status]}
    task.status = status
    if status != Status.TODO:
        task.started_at = task.started_at or timezone.now()
    task.completed_at = timezone.now() if status == Status.DONE else None

    log = Action.TASK_COMPLETED if status == Status.DONE else Action.TASK_MOVED
    if old == Status.DONE:
        log = Action.TASK_REOPENED
        # Quem a concluiu pode ter saído do projeto desde então (RN-20).
        if task.assignee_id and _participant(task.project, task.assignee_id) is None:
            changes["assignee"] = [task.assignee_id, None]
            task.assignee = None
    task.save()
    _log(log, actor, task, changes=changes)
    return task


@transaction.atomic
def delete_task(*, actor: User, task_id: int) -> None:
    """Sai do quadro e do progresso; permanece no banco e no histórico (RN-22)."""
    task = _lock_task(actor, task_id, TaskAction.DELETE)
    task.deleted_at = timezone.now()
    task.save(update_fields=["deleted_at"])
    _log(Action.TASK_DELETED, actor, task)


def unassign_open_tasks(*, actor: User, project: Project, person: User) -> None:
    """Quem sai do projeto deixa as tarefas abertas para a equipe redistribuir (RN-07, RN-23).

    Chamado com o projeto já travado, na transação de quem está mudando a equipe.
    """
    count = (
        Task.objects.open()
        .filter(project=project, assignee=person)
        .update(assignee=None, version=F("version") + 1, updated_at=timezone.now())
    )
    if count:
        record(
            Action.TASKS_UNASSIGNED,
            actor=actor,
            project=project,
            target_user=person,
            changes={"count": count},
        )


def _clean_body(body: str) -> str:
    body = body.strip()
    if not body:
        raise ValidationError({"body": "Escreva o comentário."})
    return body


@transaction.atomic
def add_comment(*, actor: User, task_id: int, body: str) -> Task:
    # O texto fica só no comentário: no histórico, sobreviveria à exclusão.
    body = _clean_body(body)
    task = _lock_task(actor, task_id, TaskAction.COMMENT)
    Comment.objects.create(task=task, author=actor, body=body)
    _log(Action.TASK_COMMENTED, actor, task)
    return task


def _lock_comment(actor: User, comment_id: int, action: CommentAction) -> Comment:
    task_id = Comment.objects.values_list("task_id", flat=True).get(pk=comment_id)
    task = _lock_task(actor, task_id, TaskAction.COMMENT)
    comment = Comment.objects.select_related("author").filter(pk=comment_id).first()
    if comment is None:
        raise DomainError("not_found", "Este comentário foi excluído.", status=404)
    comment.task = task
    if action not in policies.comment_actions(actor, comment, task.project):
        raise PermissionDenied
    return comment


@transaction.atomic
def edit_comment(*, actor: User, comment_id: int, body: str) -> Task:
    body = _clean_body(body)
    comment = _lock_comment(actor, comment_id, CommentAction.EDIT)
    if body != comment.body:
        comment.body = body
        comment.edited_at = timezone.now()
        comment.save(update_fields=["body", "edited_at"])
        _log(Action.TASK_COMMENT_EDITED, actor, comment.task)
    return comment.task


@transaction.atomic
def delete_comment(*, actor: User, comment_id: int) -> Task:
    comment = _lock_comment(actor, comment_id, CommentAction.DELETE)
    comment.deleted_at = timezone.now()
    comment.save(update_fields=["deleted_at"])
    _log(Action.TASK_COMMENT_DELETED, actor, comment.task, person=comment.author)
    return comment.task
