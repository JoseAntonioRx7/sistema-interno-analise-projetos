"""Testes automatizados. Usam PostgreSQL real, nunca SQLite: as travas precisam funcionar."""

from .base import *

env.read_env(ROOT_DIR / ".env")

SECRET_KEY = "chave-fixa-usada-somente-nos-testes"
ALLOWED_HOSTS = ["testserver", "localhost", "127.0.0.1"]
DATABASES = {"default": database_from_env()}
LOGGING = logging_config("text")

# Argon2 é lento de propósito. Nos testes, um hash rápido basta.
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]
