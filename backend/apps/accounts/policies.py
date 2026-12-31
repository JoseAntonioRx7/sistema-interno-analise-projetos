"""Quem pode o quê em contas de usuário. A interface recebe estas respostas prontas."""

from django.db import models

from .models import User


class Permission(models.TextChoices):
    """Permissões que não dependem de um registro específico."""

    VIEW_TEAM = "team.view", "Ver a equipe"
    MANAGE_USERS = "users.manage", "Gerenciar contas"
    CREATE_PROJECTS = "projects.create", "Criar projetos"
    MANAGE_CATEGORIES = "categories.manage", "Gerenciar categorias"
    WORK = "tasks.work", "Receber tarefas, registrar ideias e comentar"
    EVALUATE_IDEAS = "ideas.evaluate", "Avaliar e converter ideias"


class UserAction(models.TextChoices):
    EDIT = "edit", "Editar nome e e-mail"
    CHANGE_ROLE = "change_role", "Alterar perfil de acesso"
    CREATE_LINK = "create_link", "Gerar link de acesso"
    DEACTIVATE = "deactivate", "Desativar"
    REACTIVATE = "reactivate", "Reativar"


ROLE_PERMISSIONS: dict[str, list[Permission]] = {
    User.Role.ADMIN: list(Permission),
    User.Role.COORDINATOR: [
        Permission.VIEW_TEAM,
        Permission.CREATE_PROJECTS,
        Permission.MANAGE_CATEGORIES,
        Permission.WORK,
        Permission.EVALUATE_IDEAS,
    ],
    User.Role.MEMBER: [Permission.WORK],
    User.Role.VIEWER: [],
}


def permissions_of(user: User) -> list[Permission]:
    return ROLE_PERMISSIONS[user.role]


def has_permission(user: User, permission: Permission) -> bool:
    return user.is_active and permission in permissions_of(user)


def user_actions(actor: User, target: User) -> list[UserAction]:
    if not has_permission(actor, Permission.MANAGE_USERS):
        return []
    if actor.pk == target.pk:
        # Ninguém rebaixa ou desativa a si mesmo. Como só um Administrador ativo
        # altera contas, sempre resta pelo menos um (RN-35).
        return [UserAction.EDIT]
    if not target.is_active:
        return [UserAction.REACTIVATE]
    return [
        UserAction.EDIT,
        UserAction.CHANGE_ROLE,
        UserAction.CREATE_LINK,
        UserAction.DEACTIVATE,
    ]
