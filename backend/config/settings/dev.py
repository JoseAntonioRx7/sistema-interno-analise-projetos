"""Desenvolvimento local. Lê o arquivo .env da raiz do repositório."""

from .base import *

env.read_env(ROOT_DIR / ".env")

DEBUG = True
SECRET_KEY = env("DJANGO_SECRET_KEY")
ALLOWED_HOSTS = ["localhost", "127.0.0.1"]
DATABASES = {"default": database_from_env()}
LOGGING = logging_config("text")

# O Vite recebe o navegador nesta porta e repassa /api ao Django.
CSRF_TRUSTED_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"]
