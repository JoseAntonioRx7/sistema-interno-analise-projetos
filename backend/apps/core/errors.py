"""Formato único de erro da API: {code, message, fields}."""

from django.core.exceptions import ObjectDoesNotExist
from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import Http404, JsonResponse
from rest_framework import exceptions
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

NOT_FOUND = {"code": "not_found", "message": "Não encontrado.", "fields": {}}
SERVER_ERROR = {
    "code": "server_error",
    "message": "Erro interno. Tente novamente em instantes.",
    "fields": {},
}


CSRF_FAILED = {
    "code": "csrf_failed",
    "message": "A página ficou aberta por muito tempo. Recarregue e tente de novo.",
    "fields": {},
}


class DomainError(Exception):
    """Regra de negócio que impede a ação. Os serviços lançam, a API traduz."""

    def __init__(self, code: str, message: str, *, status: int = 409):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def _from_django(exc: DjangoValidationError) -> exceptions.ValidationError:
    if not hasattr(exc, "error_dict"):
        return exceptions.ValidationError(exc.messages)
    fields = {("non_field_errors" if k == "__all__" else k): v for k, v in exc.message_dict.items()}
    return exceptions.ValidationError(fields)


def exception_handler(exc: Exception, context: dict) -> Response | None:
    if isinstance(exc, DomainError):
        body = {"code": exc.code, "message": exc.message, "fields": {}}
        return Response(body, status=exc.status)
    if isinstance(exc, DjangoValidationError):
        exc = _from_django(exc)
    if isinstance(exc, ObjectDoesNotExist):
        # A view encontrou o registro, mas ele foi excluído enquanto o serviço esperava a trava.
        exc = Http404()

    response = drf_exception_handler(exc, context)
    if response is None:
        return None  # erro inesperado: segue para o log e para server_error

    if isinstance(exc, exceptions.ValidationError):
        detail = exc.detail if isinstance(exc.detail, dict) else {"non_field_errors": exc.detail}
        response.data = {
            "code": "invalid",
            "message": "Revise os campos indicados.",
            "fields": detail,
        }
    elif response.status_code == 404:
        response.data = NOT_FOUND
    else:
        # PermissionDenied do Django não tem `detail`; o DRF já o traduziu em response.data.
        detail = response.data["detail"]
        response.data = {"code": detail.code, "message": str(detail), "fields": {}}
    return response


def csrf_failure(request, reason="") -> JsonResponse:
    return JsonResponse(CSRF_FAILED, status=403)


def not_found(request, exception) -> JsonResponse:
    return JsonResponse(NOT_FOUND, status=404)


def server_error(request) -> JsonResponse:
    return JsonResponse(SERVER_ERROR, status=500)
