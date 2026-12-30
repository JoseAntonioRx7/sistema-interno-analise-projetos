from django.contrib.auth.hashers import UNUSABLE_PASSWORD_PREFIX
from django.db.models import QuerySet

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
