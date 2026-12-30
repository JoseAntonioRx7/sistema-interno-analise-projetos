"""Link de acesso: serve para o convite e para redefinir a senha (RN-32, RN-40)."""

from dataclasses import dataclass
from datetime import datetime, timedelta

from django.conf import settings
from django.contrib.auth.tokens import PasswordResetTokenGenerator
from django.utils import timezone

from .models import User


class AccessLinkGenerator(PasswordResetTokenGenerator):
    """O token deixa de valer se a senha mudar, a pessoa entrar, a conta for
    desativada ou outro link for gerado. Nada fica gravado além da versão."""

    key_salt = "apps.accounts.links.AccessLinkGenerator"

    def _make_hash_value(self, user, timestamp):
        base = super()._make_hash_value(user, timestamp)
        return f"{base}|{user.access_link_version}|{user.is_active}"


_generator = AccessLinkGenerator()


@dataclass(frozen=True)
class AccessLink:
    path: str
    expires_at: datetime


def make_link(user: User) -> AccessLink:
    # Depois do "#", o navegador não envia ao servidor: o token não aparece em logs.
    return AccessLink(
        path=f"/definir-senha#{user.pk}.{_generator.make_token(user)}",
        expires_at=timezone.now() + timedelta(seconds=settings.PASSWORD_RESET_TIMEOUT),
    )


def split_key(key: str) -> tuple[int, str] | None:
    """Separa "12.token". Devolve None se o formato não for esse."""
    user_id, _, token = key.partition(".")
    if not (user_id.isascii() and user_id.isdigit() and len(user_id) <= 18 and token):
        return None
    return int(user_id), token


def is_valid(user: User, token: str) -> bool:
    return user.is_active and _generator.check_token(user, token)
