"""Quem pode o quê em cada tarefa. `member` diz se a pessoa colabora no projeto."""

from django.db import models

from apps.accounts.models import User
from apps.accounts.policies import Permission, has_permission
from apps.projects.models import Project

from .models import Comment, Task

COORDINATION = {User.Role.ADMIN, User.Role.COORDINATOR}


class TaskAction(models.TextChoices):
    EDIT = "edit", "Editar"
    MOVE = "move", "Mudar o status"
    ASSIGN = "assign", "Definir o responsável"
    TAKE = "take", "Assumir"
    DELETE = "delete", "Excluir"
    COMMENT = "comment", "Comentar"


class CommentAction(models.TextChoices):
    EDIT = "edit", "Editar"
    DELETE = "delete", "Excluir"


A = TaskAction


def _can_write(actor: User, project: Project) -> bool:
    """Projeto encerrado é só para consulta (RN-11, RN-24)."""
    return has_permission(actor, Permission.WORK) and not project.is_closed


def manages(actor: User, project: Project) -> bool:
    return actor.role in COORDINATION or project.leader_id == actor.pk


def _helps(actor: User, project: Project, member: bool) -> bool:
    # Antes de começar, só a coordenação prevê tarefas (RN-24).
    return member and project.status in Project.RUNNING


def can_create(actor: User, project: Project, *, member: bool) -> bool:
    return _can_write(actor, project) and (
        manages(actor, project) or _helps(actor, project, member)
    )


def task_actions(actor: User, task: Task, *, member: bool) -> list[TaskAction]:
    project = task.project
    if not _can_write(actor, project):
        return []
    manager = manages(actor, project)
    helper = _helps(actor, project, member)
    editor = manager or (helper and actor.pk in {task.created_by_id, task.assignee_id})
    unassigned = task.assignee_id is None
    allowed = {
        A.EDIT: editor,
        A.MOVE: editor,
        # Sem gerenciar o projeto, a pessoa só decide por si: assume ou deixa a tarefa.
        A.ASSIGN: manager or (editor and (unassigned or task.assignee_id == actor.pk)),
        A.TAKE: unassigned
        and task.status != Task.Status.DONE
        and (member or project.leader_id == actor.pk)
        and (manager or helper),
        A.DELETE: manager,
        A.COMMENT: True,
    }
    return [action for action in A if allowed[action]]


def comment_actions(actor: User, comment: Comment, project: Project) -> list[CommentAction]:
    if not _can_write(actor, project):
        return []
    if comment.author_id == actor.pk:
        return list(CommentAction)
    return [CommentAction.DELETE] if actor.role == User.Role.ADMIN else []
