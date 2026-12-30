from uuid import uuid4

from .logs import request_id_var


class RequestIDMiddleware:
    """Gera um identificador por requisição e o devolve no cabeçalho X-Request-ID.

    O valor nunca vem do cliente, para que ninguém consiga forjar linhas de log.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        request_id = uuid4().hex
        request.request_id = request_id
        token = request_id_var.set(request_id)
        try:
            response = self.get_response(request)
        finally:
            request_id_var.reset(token)
        response["X-Request-ID"] = request_id
        return response
