"""Toda alteração em contas passa por aqui."""

from axes.utils import reset as reset_login_attempts
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction

from apps.activity.models import ActivityLog
from apps.activity.services import record
from apps.core.errors import DomainError
from apps.projects import selectors as project_selectors
from apps.projects import services as project_services

from . import links, policies
from .models import User
from .policies import UserAction

Action = ActivityLog.Action


def _lock_active_admins(actor: User) -> None:
    """Coloca em fila as alterações de contas e confere se o autor ainda é Administrador.

    Sem a fila, dois Administradores poderiam rebaixar um ao outro ao mesmo tempo
    e deixar o sistema sem nenhum. `no_key` deixa passar quem só referencia a conta, como
    o histórico de um projeto, o que evita impasse entre as duas alterações.
    """
    admins = User.objects.select_for_update(no_key=True).filter(
        role=User.Role.ADMIN, is_active=True
    )
    if actor.pk not in [admin.pk for admin in admins.order_by("pk")]:
        raise PermissionDenied


def _lock_target(actor: User, user_id: int, action: UserAction) -> User:
    _lock_active_admins(actor)
    target = User.objects.select_for_update(no_key=True).get(pk=user_id)
    _ensure_allowed(actor, target, action)
    return target


def _ensure_allowed(actor: User, target: User, action: UserAction) -> None:
    if action in policies.user_actions(actor, target):
        return
    if actor.pk == target.pk:
        raise DomainError(
            "own_account", "Você não pode fazer isso na própria conta. Peça a outro administrador."
        )
    raise DomainError("status_changed", "A situação desta conta mudou. Recarregue a página.")


def _renew_link(user: User) -> links.AccessLink:
    user.access_link_version += 1
    user.save(update_fields=["access_link_version"])
    return links.make_link(user)


@transaction.atomic
def invite_user(
    *, actor: User, full_name: str, email: str, role: str
) -> tuple[User, links.AccessLink]:
    _lock_active_admins(actor)
    user = User.objects.create_user(email, full_name, role=role)
    link = _renew_link(user)
    record(Action.USER_INVITED, actor=actor, target_user=user, changes={"role": [None, role]})
    return user, link


@transaction.atomic
def create_access_link(*, actor: User, user_id: int) -> links.AccessLink:
    """Novo convite ou redefinição de senha. A senha atual vale até o link ser usado."""
    user = _lock_target(actor, user_id, UserAction.CREATE_LINK)
    link = _renew_link(user)
    record(Action.USER_LINK_CREATED, actor=actor, target_user=user)
    return link


@transaction.atomic
def update_user(*, actor: User, user_id: int, full_name: str, email: str, role: str) -> User:
    # Visualizador não lidera nem recebe tarefas (RN-13). Projetos são travados antes da conta.
    stops_working = role == User.Role.VIEWER
    projects = project_services.lock_projects_of(user_id) if stops_working else []
    user = _lock_target(actor, user_id, UserAction.EDIT)
    new_values = {"full_name": full_name.strip(), "email": email.strip().lower()}
    changed = [name for name, value in new_values.items() if getattr(user, name) != value]
    old_role = user.role
    if role != old_role:
        _ensure_allowed(actor, user, UserAction.CHANGE_ROLE)
        if stops_working and project_selectors.led_projects(user.pk).exists():
            raise DomainError(
                "leads_projects",
                "Esta pessoa lidera projetos em curso, e Visualizador não pode liderar. "
                "Troque o líder desses projetos antes.",
            )

    for name, value in new_values.items():
        setattr(user, name, value)
    user.role = role
    user.full_clean()
    user.save(update_fields=[*new_values, "role"])

    if changed:
        # Só o nome dos campos: os valores são dados pessoais e sobreviveriam à anonimização.
        record(Action.USER_UPDATED, actor=actor, target_user=user, changes={"fields": changed})
    if role != old_role:
        changes = {"role": [old_role, role]}
        record(Action.USER_ROLE_CHANGED, actor=actor, target_user=user, changes=changes)
        if stops_working:
            project_services.release_tasks_of(actor=actor, person=user, projects=projects)
    return user


@transaction.atomic
def deactivate_user(
    *, actor: User, user_id: int, destinations: dict[int, int | None] | None = None
) -> User:
    """O acesso cai na requisição seguinte: a sessão só vale para conta ativa (RN-33).

    `destinations` diz, para cada projeto que a pessoa lidera, quem assume ou `None`
    para devolvê-lo. Tudo acontece junto ou nada acontece (RN-34).
    """
    projects = project_services.lock_projects_of(user_id)
    user = _lock_target(actor, user_id, UserAction.DEACTIVATE)
    user.is_active = False
    user.access_link_version += 1  # um link antigo não volta a valer com a reativação
    user.save(update_fields=["is_active", "access_link_version"])
    project_services.hand_over_projects(
        actor=actor, leader=user, projects=projects, destinations=destinations or {}
    )
    project_services.release_tasks_of(actor=actor, person=user, projects=projects)
    record(Action.USER_DEACTIVATED, actor=actor, target_user=user)
    return user


@transaction.atomic
def reactivate_user(*, actor: User, user_id: int) -> User:
    user = _lock_target(actor, user_id, UserAction.REACTIVATE)
    user.is_active = True
    user.save(update_fields=["is_active"])
    record(Action.USER_REACTIVATED, actor=actor, target_user=user)
    return user


def user_from_link(key: str, *, lock: bool = False) -> User:
    parts = links.split_key(key)
    if parts:
        user_id, token = parts
        users = User.objects.select_for_update() if lock else User.objects
        user = users.filter(pk=user_id).first()
        if user and links.is_valid(user, token):
            return user
    raise DomainError(
        "invalid_link",
        "Este link expirou ou já foi usado. Peça um novo a um administrador.",
        status=400,
    )


def _save_password(user: User, password: str) -> None:
    try:
        validate_password(password, user)
    except ValidationError as error:
        raise ValidationError({"password": error.messages}) from error
    user.set_password(password)
    user.save(update_fields=["password"])


@transaction.atomic
def set_password_with_link(*, key: str, password: str) -> User:
    # A trava impede que o mesmo link seja usado duas vezes ao mesmo tempo.
    user = user_from_link(key, lock=True)
    _save_password(user, password)
    reset_login_attempts(username=user.email)
    record(Action.USER_PASSWORD_SET, actor=user, target_user=user)
    return user


@transaction.atomic
def change_password(*, user: User, current_password: str, password: str) -> None:
    if not user.check_password(current_password):
        raise ValidationError({"current_password": "A senha atual não confere."})
    _save_password(user, password)
    record(Action.USER_PASSWORD_CHANGED, actor=user, target_user=user)
