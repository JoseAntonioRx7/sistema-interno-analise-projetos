"""O que projetos, tarefas e ideias têm em comum ao serem editados."""

from datetime import date

from django.db import models

from .errors import DomainError


def _loggable(value):
    if isinstance(value, date):
        return value.isoformat()
    return str(value) if isinstance(value, models.Model) else value


def apply_changes(instance: models.Model, names: list[str], values: dict) -> dict:
    """Aplica os valores e devolve o que mudou, no formato do histórico."""
    changes = {}
    for name in names:
        old, new = getattr(instance, name), values[name]
        if old != new:
            changes[name] = [_loggable(old), _loggable(new)]
            setattr(instance, name, new)
    return changes


def refuse_stale(instance: models.Model, version: int, what: str) -> None:
    """Recusa a gravação sobre dados antigos (RN-38). `what` completa "alterou…"."""
    if instance.version != version:
        raise DomainError(
            "stale_version",
            f"Outra pessoa alterou {what} enquanto você editava. "
            "Copie o que escreveu, recarregue a página e tente de novo.",
        )
