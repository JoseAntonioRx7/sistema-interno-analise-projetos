"""Toda alteração em projetos e categorias passa por aqui."""

from datetime import date

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.db.models import Q, QuerySet
from django.utils import timezone

from apps.accounts import policies as account_policies
from apps.accounts.models import User
from apps.accounts.selectors import people_for_work
from apps.activity.models import ActivityLog
from apps.activity.services import record
from apps.core.errors import DomainError
from apps.tasks.models import Task
from apps.tasks.services import unassign_open_tasks

from . import policies, selectors
from .models import Category, Project, ProjectLink, ProjectMember
from .policies import ProjectAction

Action = ActivityLog.Action
Permission = account_policies.Permission

EDITABLE = [
    "name",
    "objective",
    "problem",
    "description",
    "notes",
    "category",
    "priority",
    "planned_start",
    "planned_end",
]


def _require(actor: User, permission: Permission) -> None:
    if not account_policies.has_permission(actor, permission):
        raise PermissionDenied


def _lock_project(actor: User, project_id: int, action: ProjectAction) -> Project:
    """Coloca em fila as alterações do mesmo projeto e só então confere se a ação cabe."""
    Project.objects.select_for_update().get(pk=project_id)
    # Relido depois da trava: a contagem de tarefas precisa ser a de agora, e o banco não
    # permite travar e contar na mesma consulta.
    project = selectors.with_progress(Project.objects).get(pk=project_id)
    if not policies.role_allows(actor, project, action):
        raise PermissionDenied
    if not policies.status_allows(project, action):
        if action == ProjectAction.CLAIM and project.status in Project.RUNNING:
            raise _already_claimed(actor, project)
        raise DomainError(
            "invalid_transition",
            f"Este projeto está com o status “{project.get_status_display()}”, "
            "que não permite esta ação. Recarregue a página.",
        )
    return project


def _already_claimed(actor: User, project: Project) -> DomainError:
    """Diz quem chegou antes (RN-04)."""
    mine = project.leader_id == actor.pk
    return DomainError(
        "project_already_claimed",
        "Você já lidera este projeto."
        if mine
        else f"Este projeto já foi assumido por {project.leader.full_name}.",
    )


def _participant(field: str, user_id: int) -> User:
    # A trava espera uma desativação em curso. `no_key` não disputa com quem só referencia a conta.
    user = people_for_work().select_for_update(no_key=True).filter(pk=user_id).first()
    if user is None:
        raise ValidationError(
            {field: "Escolha uma pessoa com conta ativa que não seja Visualizador."}
        )
    return user


def _loggable(value):
    if isinstance(value, date):
        return value.isoformat()
    return str(value) if isinstance(value, Category) else value


def _apply(project: Project, values: dict) -> dict:
    """Aplica os valores e devolve o que mudou, no formato do histórico."""
    changes = {}
    for name in EDITABLE:
        old, new = getattr(project, name), values[name]
        if old != new:
            changes[name] = [_loggable(old), _loggable(new)]
            setattr(project, name, new)
    if "category" in changes and project.category and not project.category.is_active:
        raise ValidationError({"category": "Esta categoria está desativada. Escolha outra."})
    if (
        project.planned_start
        and project.planned_end
        and project.planned_end < project.planned_start
    ):
        raise ValidationError({"planned_end": "O prazo não pode ser anterior ao início previsto."})
    return changes


def _set_baseline(project: Project) -> None:
    """Prazo original: o do começo do projeto ou o primeiro definido depois disso (RN-17)."""
    if project.actual_start and project.baseline_end is None:
        project.baseline_end = project.planned_end


@transaction.atomic
def create_project(*, actor: User, **values) -> Project:
    _require(actor, Permission.CREATE_PROJECTS)
    project = Project(created_by=actor)
    _apply(project, values)
    project.full_clean()
    project.save()
    record(Action.PROJECT_CREATED, actor=actor, project=project)
    return project


@transaction.atomic
def update_project(*, actor: User, project_id: int, version: int, **values) -> Project:
    project = _lock_project(actor, project_id, ProjectAction.EDIT)
    if project.version != version:
        raise DomainError(
            "stale_version",
            "Outra pessoa alterou este projeto enquanto você editava. "
            "Copie o que escreveu, recarregue a página e tente de novo.",
        )
    changes = _apply(project, values)
    if not changes:
        return project
    _set_baseline(project)
    project.version += 1
    project.full_clean()
    project.save()
    record(Action.PROJECT_UPDATED, actor=actor, project=project, changes=changes)
    return project


def _move(project: Project, new: Project.Status, reason: str = "") -> dict:
    """Troca o status e devolve a mudança para o histórico."""
    old = project.status
    project.status = new
    project.status_reason = reason if new in Project.NEEDS_REASON else ""
    project.status_changed_at = timezone.now()
    changes = {"status": [old, new]}
    if reason:
        changes["reason"] = reason
    return changes


def _clean_reason(reason: str) -> str:
    reason = reason.strip()
    if not reason:
        raise ValidationError({"reason": "Informe o motivo."})
    return reason


def _set_leader(project: Project, leader: User) -> None:
    # Quem lidera deixa de constar como colaborador (RN-01).
    ProjectMember.objects.filter(project=project, user=leader).delete()
    project.leader = leader


def _begin(actor: User, project: Project, leader: User, log: Action) -> Project:
    """Entrada em andamento, seja quem for que escolheu o líder."""
    _set_leader(project, leader)
    changes = _move(project, Project.Status.IN_PROGRESS)
    project.actual_start = project.actual_start or timezone.localdate()  # RN-06
    _set_baseline(project)
    project.save()
    record(log, actor=actor, project=project, target_user=leader, changes=changes)
    return project


def _change_leader(actor: User, project: Project, leader: User) -> Project:
    previous = project.leader
    changes = {"leader": [previous.pk, leader.pk]}
    _set_leader(project, leader)
    project.save()
    record(
        Action.PROJECT_LEADER_CHANGED,
        actor=actor,
        project=project,
        target_user=leader,
        changes=changes,
    )
    unassign_open_tasks(actor=actor, project=project, person=previous)
    return project


def _release(actor: User, project: Project, reason: str) -> Project:
    """Volta a Disponível sem líder; tarefas, colaboradores e histórico permanecem (RN-07)."""
    previous = project.leader
    changes = _move(project, Project.Status.AVAILABLE, reason)
    project.leader = None
    project.save()
    record(
        Action.PROJECT_RELEASED,
        actor=actor,
        project=project,
        target_user=previous,
        changes=changes,
    )
    unassign_open_tasks(actor=actor, project=project, person=previous)
    return project


@transaction.atomic
def _simple_transition(
    actor: User, project_id: int, action: ProjectAction, log: Action, reason: str = ""
) -> Project:
    project = _lock_project(actor, project_id, action)
    changes = _move(project, policies.TRANSITIONS[action][1], reason)
    project.save()
    record(log, actor=actor, project=project, changes=changes)
    return project


def publish_project(*, actor: User, project_id: int) -> Project:
    return _simple_transition(actor, project_id, ProjectAction.PUBLISH, Action.PROJECT_PUBLISHED)


def withdraw_project(*, actor: User, project_id: int) -> Project:
    return _simple_transition(actor, project_id, ProjectAction.WITHDRAW, Action.PROJECT_WITHDRAWN)


def resume_project(*, actor: User, project_id: int) -> Project:
    return _simple_transition(actor, project_id, ProjectAction.RESUME, Action.PROJECT_RESUMED)


def hold_project(*, actor: User, project_id: int, reason: str) -> Project:
    """Pausa decidida pela equipe (RN-08)."""
    return _simple_transition(
        actor, project_id, ProjectAction.HOLD, Action.PROJECT_HELD, _clean_reason(reason)
    )


def block_project(*, actor: User, project_id: int, reason: str) -> Project:
    """Impedimento externo (RN-08)."""
    return _simple_transition(
        actor, project_id, ProjectAction.BLOCK, Action.PROJECT_BLOCKED, _clean_reason(reason)
    )


def cancel_project(*, actor: User, project_id: int, reason: str) -> Project:
    return _simple_transition(
        actor, project_id, ProjectAction.CANCEL, Action.PROJECT_CANCELLED, _clean_reason(reason)
    )


@transaction.atomic
def start_project(*, actor: User, project_id: int, leader_id: int) -> Project:
    """Sai do planejamento direto para a execução, com líder definido."""
    project = _lock_project(actor, project_id, ProjectAction.START)
    leader = _participant("leader_id", leader_id)
    return _begin(actor, project, leader, Action.PROJECT_STARTED)


@transaction.atomic
def claim_project(*, actor: User, project_id: int) -> Project:
    """Quem chega primeiro lidera (RN-04, RN-05). A trava do projeto põe os pedidos em fila."""
    project = _lock_project(actor, project_id, ProjectAction.CLAIM)
    # Relê a conta com trava: ela pode ter sido desativada enquanto o pedido esperava.
    leader = people_for_work().select_for_update(no_key=True).filter(pk=actor.pk).first()
    if leader is None:
        raise PermissionDenied
    return _begin(actor, project, leader, Action.PROJECT_CLAIMED)


@transaction.atomic
def assign_leader(*, actor: User, project_id: int, leader_id: int) -> Project:
    """Designa em um projeto disponível ou troca o líder de um que já está em curso."""
    project = _lock_project(actor, project_id, ProjectAction.ASSIGN_LEADER)
    if project.leader_id == leader_id:
        raise ValidationError({"leader_id": "Esta pessoa já lidera o projeto."})
    leader = _participant("leader_id", leader_id)
    if project.status == Project.Status.AVAILABLE:
        return _begin(actor, project, leader, Action.PROJECT_ASSIGNED)
    return _change_leader(actor, project, leader)


@transaction.atomic
def release_project(*, actor: User, project_id: int, reason: str) -> Project:
    reason = _clean_reason(reason)
    return _release(actor, _lock_project(actor, project_id, ProjectAction.RELEASE), reason)


def _with_open_tasks(user_id: int) -> QuerySet:
    return Task.objects.open().filter(assignee=user_id).values_list("project_id", flat=True)


def lock_projects_of(user_id: int) -> list[Project]:
    """Projetos que uma pessoa lidera ou em que tem tarefas abertas. Vem antes da trava da conta.

    Todas as alterações travam primeiro o projeto e depois a pessoa. A ordem inversa
    faria uma troca de líder e uma desativação esperarem uma pela outra.
    """
    projects = Project.objects.filter(
        Q(pk__in=selectors.led_projects(user_id).values("pk")) | Q(pk__in=_with_open_tasks(user_id))
    )
    return list(projects.order_by("pk").select_for_update())


def release_tasks_of(*, actor: User, person: User, projects: list[Project]) -> None:
    """As tarefas abertas de quem não trabalha mais ficam sem responsável (RN-34).

    `projects` vem de `lock_projects_of`, e a conta já está travada: ninguém lhe atribui mais nada.
    """
    if not set(_with_open_tasks(person.pk)) <= {project.pk for project in projects}:
        raise DomainError(
            "work_changed", "Esta pessoa acabou de receber uma tarefa. Tente de novo."
        )
    for project in projects:
        unassign_open_tasks(actor=actor, project=project, person=person)


def hand_over_projects(
    *, actor: User, leader: User, projects: list[Project], destinations: dict[int, int | None]
) -> None:
    """Dá destino a cada projeto de quem está saindo: outro líder ou, com `None`, a devolução.

    Chamado com a conta já travada, então ninguém assume em nome dela depois desta conferência.
    """
    led = {project.pk: project for project in projects if project.leader_id == leader.pk}
    current = set(selectors.led_projects(leader.pk).values_list("pk", flat=True))
    if current != set(destinations) or not current <= set(led):
        raise DomainError(
            "projects_without_destination",
            "Defina o destino de todos os projetos que esta pessoa lidera hoje.",
        )
    for project_id, new_leader_id in destinations.items():
        project = led[project_id]
        if new_leader_id is None:
            _release(actor, project, "A conta de quem liderava foi desativada.")
        else:
            _change_leader(actor, project, _participant("handovers", new_leader_id))


@transaction.atomic
def complete_project(*, actor: User, project_id: int) -> Project:
    project = _lock_project(actor, project_id, ProjectAction.COMPLETE)
    missing = project.tasks_total - project.tasks_done
    if missing:  # RN-09
        count = "Ainda falta 1 tarefa" if missing == 1 else f"Ainda faltam {missing} tarefas"
        raise DomainError(
            "open_tasks", f"{count}. O projeto só é concluído quando nenhuma estiver aberta."
        )
    changes = _move(project, Project.Status.COMPLETED)
    project.actual_end = timezone.localdate()
    project.save()
    record(Action.PROJECT_COMPLETED, actor=actor, project=project, changes=changes)
    return project


@transaction.atomic
def reopen_project(*, actor: User, project_id: int, leader_id: int, reason: str) -> Project:
    """O líder é confirmado na reabertura: o anterior pode ter saído da empresa (RN-10)."""
    reason = _clean_reason(reason)
    project = _lock_project(actor, project_id, ProjectAction.REOPEN)
    leader = _participant("leader_id", leader_id)
    changes = _move(project, Project.Status.IN_PROGRESS, reason)
    if project.leader_id != leader.pk:
        changes["leader"] = [project.leader_id, leader.pk]
    _set_leader(project, leader)
    project.actual_end = None
    project.save()
    record(
        Action.PROJECT_REOPENED, actor=actor, project=project, target_user=leader, changes=changes
    )
    return project


@transaction.atomic
def reactivate_project(*, actor: User, project_id: int, reason: str) -> Project:
    """Cancelado volta a planejamento, sem líder (RN-10)."""
    reason = _clean_reason(reason)
    project = _lock_project(actor, project_id, ProjectAction.REACTIVATE)
    changes = _move(project, Project.Status.PLANNING, reason)
    previous, project.leader = project.leader, None
    project.save()
    record(Action.PROJECT_REACTIVATED, actor=actor, project=project, changes=changes)
    if previous:
        unassign_open_tasks(actor=actor, project=project, person=previous)
    return project


@transaction.atomic
def delete_project(*, actor: User, project_id: int) -> None:
    """Tira das telas um cadastro feito por engano. O registro permanece no banco (RN-12)."""
    project = _lock_project(actor, project_id, ProjectAction.DELETE)
    project.deleted_at = timezone.now()
    project.save(update_fields=["deleted_at"])
    record(Action.PROJECT_DELETED, actor=actor, project=project)


@transaction.atomic
def add_member(*, actor: User, project_id: int, user_id: int) -> Project:
    project = _lock_project(actor, project_id, ProjectAction.MANAGE_MEMBERS)
    if project.leader_id == user_id:
        raise ValidationError({"user_id": "Esta pessoa já lidera o projeto."})
    user = _participant("user_id", user_id)
    _, created = ProjectMember.objects.get_or_create(
        project=project, user=user, defaults={"added_by": actor}
    )
    if not created:
        raise ValidationError({"user_id": "Esta pessoa já colabora no projeto."})
    record(Action.PROJECT_MEMBER_ADDED, actor=actor, project=project, target_user=user)
    return project


@transaction.atomic
def remove_member(*, actor: User, project_id: int, user_id: int) -> Project:
    project = _lock_project(actor, project_id, ProjectAction.MANAGE_MEMBERS)
    member = ProjectMember.objects.select_related("user").get(project=project, user=user_id)
    member.delete()
    record(Action.PROJECT_MEMBER_REMOVED, actor=actor, project=project, target_user=member.user)
    unassign_open_tasks(actor=actor, project=project, person=member.user)  # RN-23
    return project


@transaction.atomic
def add_link(*, actor: User, project_id: int, title: str, url: str) -> Project:
    project = _lock_project(actor, project_id, ProjectAction.EDIT)
    link = ProjectLink(project=project, title=title.strip(), url=url.strip(), created_by=actor)
    link.full_clean()
    link.save()
    changes = {"link": {"title": link.title, "url": link.url}}
    record(Action.PROJECT_LINK_ADDED, actor=actor, project=project, changes=changes)
    return project


@transaction.atomic
def remove_link(*, actor: User, project_id: int, link_id: int) -> Project:
    project = _lock_project(actor, project_id, ProjectAction.EDIT)
    link = ProjectLink.objects.get(project=project, pk=link_id)
    link.delete()
    changes = {"link": {"title": link.title, "url": link.url}}
    record(Action.PROJECT_LINK_REMOVED, actor=actor, project=project, changes=changes)
    return project


def _clean_category_name(name: str, *, ignore: int | None = None) -> str:
    name = name.strip()
    if Category.objects.filter(name__iexact=name).exclude(pk=ignore).exists():
        raise ValidationError({"name": "Já existe uma categoria com este nome."})
    return name


@transaction.atomic
def create_category(*, actor: User, name: str) -> Category:
    _require(actor, Permission.MANAGE_CATEGORIES)
    category = Category(name=_clean_category_name(name))
    category.full_clean()
    category.save()
    changes = {"id": category.pk, "name": [None, category.name]}
    record(Action.CATEGORY_CREATED, actor=actor, changes=changes)
    return category


@transaction.atomic
def update_category(*, actor: User, category_id: int, name: str, is_active: bool) -> Category:
    """Desativar só tira a categoria das novas escolhas; os projetos que a usam a mantêm."""
    _require(actor, Permission.MANAGE_CATEGORIES)
    category = Category.objects.select_for_update().get(pk=category_id)
    values = {"name": _clean_category_name(name, ignore=category.pk), "is_active": is_active}
    changes = {k: [getattr(category, k), v] for k, v in values.items() if getattr(category, k) != v}
    if not changes:
        return category
    for field, value in values.items():
        setattr(category, field, value)
    category.full_clean()
    category.save()
    record(Action.CATEGORY_UPDATED, actor=actor, changes={"id": category.pk} | changes)
    return category
