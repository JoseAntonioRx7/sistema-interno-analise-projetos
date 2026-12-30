"""Quem pode o quê em cada projeto, e em que situação. A API devolve o resultado à interface."""

from django.db import models

from apps.accounts.models import User

from .models import Project

Status = Project.Status


class ProjectAction(models.TextChoices):
    EDIT = "edit", "Editar dados, prazos e links"
    MANAGE_MEMBERS = "manage_members", "Gerenciar colaboradores"
    PUBLISH = "publish", "Publicar"
    WITHDRAW = "withdraw", "Voltar para planejamento"
    START = "start", "Iniciar com líder"
    CLAIM = "claim", "Assumir"
    ASSIGN_LEADER = "assign_leader", "Designar ou trocar líder"
    RELEASE = "release", "Devolver"
    HOLD = "hold", "Colocar em espera"
    BLOCK = "block", "Marcar como bloqueado"
    RESUME = "resume", "Retomar"
    COMPLETE = "complete", "Concluir"
    REOPEN = "reopen", "Reabrir"
    CANCEL = "cancel", "Cancelar"
    REACTIVATE = "reactivate", "Reativar"
    DELETE = "delete", "Excluir"


A = ProjectAction

# Diagrama de docs/02-regras-de-negocio.md, seção 1. O que não está aqui é recusado.
TRANSITIONS: dict[ProjectAction, tuple[list[Status], Status]] = {
    A.PUBLISH: ([Status.PLANNING], Status.AVAILABLE),
    A.WITHDRAW: ([Status.AVAILABLE], Status.PLANNING),
    A.START: ([Status.PLANNING], Status.IN_PROGRESS),
    A.CLAIM: ([Status.AVAILABLE], Status.IN_PROGRESS),
    A.RELEASE: (Project.RUNNING, Status.AVAILABLE),
    A.HOLD: ([Status.IN_PROGRESS], Status.ON_HOLD),
    A.BLOCK: ([Status.IN_PROGRESS], Status.BLOCKED),
    A.RESUME: ([Status.ON_HOLD, Status.BLOCKED], Status.IN_PROGRESS),
    A.COMPLETE: ([Status.IN_PROGRESS], Status.COMPLETED),
    A.REOPEN: ([Status.COMPLETED], Status.IN_PROGRESS),
    A.CANCEL: ([*Project.WITHOUT_LEADER, *Project.RUNNING], Status.CANCELLED),
    A.REACTIVATE: ([Status.CANCELLED], Status.PLANNING),
}
OPEN = [status for status in Status if status not in Project.CLOSED]
ALLOWED_STATUSES: dict[ProjectAction, list[Status]] = {
    A.EDIT: OPEN,
    A.MANAGE_MEMBERS: OPEN,
    # Designar inicia o projeto disponível; trocar mantém o status de quem já está em curso.
    A.ASSIGN_LEADER: [Status.AVAILABLE, *Project.RUNNING],
    A.DELETE: list(Status),
    **{action: sources for action, (sources, _) in TRANSITIONS.items()},
}

LEADER_ACTIONS = {A.EDIT, A.MANAGE_MEMBERS, A.HOLD, A.BLOCK, A.RESUME, A.RELEASE}
# Concluir ainda não está com o líder: sem tarefas, cabe à coordenação (RN-09).
COORDINATOR_ACTIONS = set(ProjectAction) - {A.DELETE}


def role_allows(actor: User, project: Project, action: ProjectAction) -> bool:
    if not actor.is_active:
        return False
    if actor.role == User.Role.ADMIN:
        return True
    if actor.role == User.Role.COORDINATOR:
        return action in COORDINATOR_ACTIONS
    if actor.role == User.Role.VIEWER:
        return False
    if action == A.CLAIM:
        return True
    is_leader = project.leader_id == actor.pk
    return is_leader and action in LEADER_ACTIONS


def status_allows(project: Project, action: ProjectAction) -> bool:
    return project.status in ALLOWED_STATUSES[action]


def project_actions(actor: User, project: Project) -> list[ProjectAction]:
    return [
        action
        for action in ProjectAction
        if status_allows(project, action) and role_allows(actor, project, action)
    ]
