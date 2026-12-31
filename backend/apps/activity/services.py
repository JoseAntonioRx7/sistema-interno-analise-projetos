from django.db import transaction

from .models import ActivityLog


def record(
    action: ActivityLog.Action,
    *,
    actor,
    target_user=None,
    project=None,
    task=None,
    idea=None,
    changes: dict | None = None,
):
    """Grava no histórico, sempre na mesma transação da alteração (RN-37)."""
    if not transaction.get_connection().in_atomic_block:
        raise RuntimeError("O histórico precisa ser gravado na transação da alteração.")
    return ActivityLog.objects.create(
        action=action,
        actor=actor,
        target_user=target_user,
        project=project,
        task=task,
        idea=idea,
        changes=changes or {},
    )
