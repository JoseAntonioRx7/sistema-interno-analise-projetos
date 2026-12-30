from django.contrib.auth.hashers import UNUSABLE_PASSWORD_PREFIX
from django.db.models import Count, Q, QuerySet

from apps.projects.models import Project

from .models import User


def people_for_work() -> QuerySet[User]:
    """Quem pode liderar, colaborar ou receber tarefas (RN-13).

    Convite pendente fica de fora: a pessoa ainda não consegue entrar para trabalhar.
    """
    return (
        User.objects.filter(is_active=True)
        .exclude(role=User.Role.VIEWER)
        .exclude(password__startswith=UNUSABLE_PASSWORD_PREFIX)
    )


def with_leading(users: QuerySet[User]) -> QuerySet[User]:
    """Acrescenta `leading`: quantos projetos em curso cada pessoa lidera."""
    current = Q(led_projects__status__in=Project.RUNNING, led_projects__deleted_at=None)
    return users.annotate(leading=Count("led_projects", filter=current))
