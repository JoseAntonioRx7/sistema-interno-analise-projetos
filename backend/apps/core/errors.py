"""Formato único de erro da API: {code, message, fields}."""

from django.http import JsonResponse
from rest_framework import exceptions
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

NOT_FOUND = {"code": "not_found", "message": "Não encontrado.", "fields": {}}
SERVER_ERROR = {
    "code": "server_error",
    "message": "Erro interno. Tente novamente em instantes.",
    "fields": {},
}


def exception_handler(exc: Exception, context: dict) -> Response | None:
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


def not_found(request, exception) -> JsonResponse:
    return JsonResponse(NOT_FOUND, status=404)


def server_error(request) -> JsonResponse:
    return JsonResponse(SERVER_ERROR, status=500)
