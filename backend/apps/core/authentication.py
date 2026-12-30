from drf_spectacular.authentication import SessionScheme
from rest_framework import authentication


class SessionAuthentication(authentication.SessionAuthentication):
    """Sessão do Django que responde 401 a quem não entrou.

    Sem `authenticate_header`, o DRF responderia 403, e a interface não saberia
    diferenciar "entre de novo" de "você não tem permissão".
    """

    def authenticate_header(self, request):
        return "Session"


class SessionAuthenticationScheme(SessionScheme):
    target_class = SessionAuthentication
    priority = 1
