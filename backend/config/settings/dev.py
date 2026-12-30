"""Desenvolvimento local. Lê o arquivo .env da raiz do repositório."""

from .base import *

env.read_env(ROOT_DIR / ".env")

DEBUG = True
SECRET_KEY = env("DJANGO_SECRET_KEY")
ALLOWED_HOSTS = ["localhost", "127.0.0.1"]
DATABASES = {"default": database_from_env()}
LOGGING = logging_config("text")
