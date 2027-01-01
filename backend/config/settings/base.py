"""Configuração comum a todos os ambientes. Nada aqui tem valor padrão para segredos."""

from datetime import timedelta
from pathlib import Path

import environ

BACKEND_DIR = Path(__file__).resolve().parents[2]
ROOT_DIR = BACKEND_DIR.parent

env = environ.Env()

DEBUG = False
ALLOWED_HOSTS: list[str] = []

INSTALLED_APPS = [
    "django.contrib.contenttypes",
    "django.contrib.auth",
    "django.contrib.sessions",
    "django.contrib.postgres",  # busca sem acentos
    "rest_framework",
    "drf_spectacular",
    "axes",
    "apps.core",
    "apps.activity",
    "apps.accounts",
    "apps.projects",
    "apps.tasks",
    "apps.ideas",
    "apps.comments",
]

MIDDLEWARE = [
    "apps.core.middleware.RequestIDMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
APPEND_SLASH = False  # as rotas da API não têm barra final

# Autenticação
AUTH_USER_MODEL = "accounts.User"
PASSWORD_HASHERS = ["django.contrib.auth.hashers.Argon2PasswordHasher"]
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {"min_length": 12},
    },
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]
PASSWORD_RESET_TIMEOUT = 60 * 60 * 24 * 3  # validade do link de acesso: 3 dias (RN-40)
SESSION_COOKIE_AGE = 60 * 60 * 24 * 7
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"
CSRF_FAILURE_VIEW = "apps.core.errors.csrf_failure"

# Bloqueio de tentativas de login (RN-41): 5 erros por conta e origem, por 15 minutos.
AUTHENTICATION_BACKENDS = [
    "axes.backends.AxesStandaloneBackend",
    "django.contrib.auth.backends.ModelBackend",
]
AXES_FAILURE_LIMIT = 5
AXES_COOLOFF_TIME = timedelta(minutes=15)
AXES_LOCKOUT_PARAMETERS = [["username", "ip_address"]]
AXES_USERNAME_FORM_FIELD = "username"  # nome usado em authenticate(), não o campo do modelo
AXES_RESET_ON_SUCCESS = True
# Insistir durante o bloqueio não o prolonga; senão, um terceiro poderia mantê-lo para sempre.
AXES_RESET_COOL_OFF_ON_FAILURE_DURING_LOCKOUT = False
AXES_VERBOSE = False
AXES_DISABLE_ACCESS_LOG = True  # não guarda IP e navegador de quem entrou (LGPD)

# A própria rota de login responde ao bloqueio, no formato de erro da API.
SILENCED_SYSTEM_CHECKS = ["axes.W002"]

# Idioma e fuso: "hoje" é sempre o dia em São Paulo (RN-15).
LANGUAGE_CODE = "pt-br"
TIME_ZONE = "America/Sao_Paulo"
USE_I18N = True
USE_TZ = True

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["apps.core.authentication.SessionAuthentication"],
    # Toda rota exige login, a menos que declare o contrário.
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": ["rest_framework.parsers.JSONParser"],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "EXCEPTION_HANDLER": "apps.core.errors.exception_handler",
}

SPECTACULAR_SETTINGS = {
    "TITLE": "Gestão de Projetos",
    "DESCRIPTION": "API interna. As regras de negócio estão em docs/02-regras-de-negocio.md.",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "ENUM_NAME_OVERRIDES": {
        "UserRole": "apps.accounts.models.User.Role",
        "UserStatus": "apps.accounts.models.User.Status",
        "UserAction": "apps.accounts.policies.UserAction",
        "Permission": "apps.accounts.policies.Permission",
        "ProjectStatus": "apps.projects.models.Project.Status",
        "Priority": "apps.projects.models.Project.Priority",
        "TaskStatus": "apps.tasks.models.Task.Status",
        "TaskAction": "apps.tasks.policies.TaskAction",
        "CommentAction": "apps.comments.policies.CommentAction",
        "IdeaStatus": "apps.ideas.models.Idea.Status",
        "Potential": "apps.ideas.models.Idea.Potential",
        "IdeaAction": "apps.ideas.policies.IdeaAction",
        "ProjectAction": "apps.projects.policies.ProjectAction",
        "AttentionReason": "apps.dashboard.selectors.AttentionReason",
        "ActivityAction": "apps.activity.models.ActivityLog.Action",
    },
}


def database_from_env() -> dict:
    return {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": env("POSTGRES_DB"),
        "USER": env("POSTGRES_USER"),
        "PASSWORD": env("POSTGRES_PASSWORD"),
        "HOST": env("POSTGRES_HOST"),
        "PORT": env("POSTGRES_PORT", default="5432"),
        "CONN_MAX_AGE": 60,
        "CONN_HEALTH_CHECKS": True,
        "OPTIONS": {"connect_timeout": 5},
    }


def logging_config(formatter: str) -> dict:
    return {
        "version": 1,
        "disable_existing_loggers": False,
        "filters": {"request_id": {"()": "apps.core.logs.RequestIDFilter"}},
        "formatters": {
            "json": {"()": "apps.core.logs.JSONFormatter"},
            "text": {"format": "{levelname} [{request_id}] {name}: {message}", "style": "{"},
        },
        "handlers": {
            "console": {
                "class": "logging.StreamHandler",
                "filters": ["request_id"],
                "formatter": formatter,
            },
        },
        "root": {"handlers": ["console"], "level": "INFO"},
        # O Django instala saída própria; aqui tudo passa pela mesma.
        "loggers": {
            "django": {"handlers": [], "level": "INFO", "propagate": True},
            "axes": {"level": "WARNING"},
        },
    }
