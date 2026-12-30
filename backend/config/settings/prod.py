"""Produção. A aplicação não inicia se faltar uma variável obrigatória."""

from django.core.exceptions import ImproperlyConfigured

from .base import *

SECRET_KEY = env("DJANGO_SECRET_KEY")
if len(SECRET_KEY) < 50 or SECRET_KEY.startswith("somente-desenvolvimento"):
    raise ImproperlyConfigured(
        "DJANGO_SECRET_KEY precisa ser um valor aleatório com 50 caracteres ou mais."
    )

ALLOWED_HOSTS = env.list("DJANGO_ALLOWED_HOSTS")
CSRF_TRUSTED_ORIGINS = [f"https://{host}" for host in ALLOWED_HOSTS]
DATABASES = {"default": database_from_env()}
LOGGING = logging_config("json")

# O Caddy termina o HTTPS e informa o protocolo original neste cabeçalho.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
AXES_CLIENT_IP_CALLABLE = "apps.accounts.network.client_ip_behind_proxy"
SECURE_SSL_REDIRECT = True
SECURE_REDIRECT_EXEMPT = [r"^api/v1/health$"]  # verificação interna, sem HTTPS
SECURE_HSTS_SECONDS = 60 * 60 * 24 * 365
SECURE_HSTS_INCLUDE_SUBDOMAINS = False  # outros subdomínios da empresa podem não ter HTTPS
SECURE_HSTS_PRELOAD = False
SILENCED_SYSTEM_CHECKS += ["security.W005", "security.W021"]  # consequência das linhas acima
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
