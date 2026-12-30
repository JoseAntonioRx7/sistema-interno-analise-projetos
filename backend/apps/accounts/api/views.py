from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny, BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.errors import DomainError
from apps.core.requests import validated

from .. import policies, selectors, services
from ..models import User
from . import serializers as s

MODEL_BACKEND = "django.contrib.auth.backends.ModelBackend"


@method_decorator([never_cache, csrf_protect], name="dispatch")
class PublicFormView(APIView):
    """Rota aberta que altera algo. O DRF só confere CSRF de quem já entrou; aqui é sempre."""

    permission_classes = [AllowAny]


class LoginView(PublicFormView):
    @extend_schema(operation_id="login", request=s.LoginInput, responses={200: s.MeOutput}, auth=[])
    def post(self, request):
        data = validated(s.LoginInput, request.data)
        # O axes marca a requisição original do Django, não a do DRF.
        http_request = request._request
        email = data["email"].strip().lower()
        user = authenticate(http_request, username=email, password=data["password"])
        if getattr(http_request, "axes_locked_out", False):
            raise DomainError(
                "too_many_attempts",
                "Muitas tentativas. Aguarde 15 minutos ou peça um novo link a um administrador.",
                status=429,
            )
        if user is None:
            raise DomainError("invalid_credentials", "E-mail ou senha incorretos.", status=400)
        login(http_request, user)
        return Response(s.MeOutput(user).data)


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(operation_id="logout", request=None, responses={204: None})
    def post(self, request):
        logout(request._request)
        return Response(status=204)


@method_decorator([never_cache, ensure_csrf_cookie], name="dispatch")
class MeView(APIView):
    """Primeira chamada da interface: diz quem está conectado e entrega o cookie CSRF."""

    @extend_schema(operation_id="me", responses={200: s.MeOutput})
    def get(self, request):
        return Response(s.MeOutput(request.user).data)


class CheckLinkView(PublicFormView):
    """Mostra de quem é o link antes de pedir a senha. Usa POST para o token não ir na URL."""

    @extend_schema(
        operation_id="check_link", request=s.LinkInput, responses={200: s.LinkOwnerOutput}, auth=[]
    )
    def post(self, request):
        user = services.user_from_link(validated(s.LinkInput, request.data)["key"])
        return Response(s.LinkOwnerOutput(user).data)


class SetPasswordView(PublicFormView):
    @extend_schema(
        operation_id="set_password",
        request=s.SetPasswordInput,
        responses={200: s.MeOutput},
        auth=[],
    )
    def post(self, request):
        user = services.set_password_with_link(**validated(s.SetPasswordInput, request.data))
        login(request._request, user, backend=MODEL_BACKEND)
        return Response(s.MeOutput(user).data)


class ChangePasswordView(APIView):
    @extend_schema(
        operation_id="change_password", request=s.ChangePasswordInput, responses={204: None}
    )
    def post(self, request):
        services.change_password(
            user=request.user, **validated(s.ChangePasswordInput, request.data)
        )
        # Mantém esta sessão e encerra as demais.
        update_session_auth_hash(request._request, request.user)
        return Response(status=204)


class CanViewTeam(BasePermission):
    def has_permission(self, request, view):
        return policies.has_permission(request.user, policies.Permission.VIEW_TEAM)


class CanManageUsers(BasePermission):
    def has_permission(self, request, view):
        return policies.has_permission(request.user, policies.Permission.MANAGE_USERS)


class UserListView(APIView):
    """Sem paginação de propósito: é a equipe de uma empresa, filtrada na própria tela."""

    def get_permissions(self):
        extra = CanViewTeam() if self.request.method == "GET" else CanManageUsers()
        return [IsAuthenticated(), extra]

    @extend_schema(operation_id="list_users", responses={200: s.UserOutput(many=True)})
    def get(self, request):
        users = s.UserOutput(
            selectors.with_leading(User.objects.all()), many=True, context={"request": request}
        )
        return Response(users.data)

    @extend_schema(operation_id="invite_user", request=s.UserInput, responses={201: s.InviteOutput})
    def post(self, request):
        user, link = services.invite_user(
            actor=request.user, **validated(s.UserInput, request.data)
        )
        user = selectors.with_leading(User.objects.all()).get(pk=user.pk)
        output = s.InviteOutput({"user": user, "link": link}, context={"request": request})
        return Response(output.data, status=201)


class PeopleView(APIView):
    """Quem pode participar de projetos. Aberta à equipe toda, por isso sem e-mail nem perfil."""

    @extend_schema(operation_id="list_people", responses={200: s.ColleagueOutput(many=True)})
    def get(self, request):
        people = selectors.with_leading(selectors.people_for_work())
        return Response(s.ColleagueOutput(people, many=True, context={"request": request}).data)


class ManageUserView(APIView):
    permission_classes = [IsAuthenticated, CanManageUsers]

    def respond(self, user: User) -> Response:
        user = selectors.with_leading(User.objects.all()).get(pk=user.pk)
        return Response(s.UserOutput(user, context={"request": self.request}).data)

    def target_id(self, user_id: int) -> int:
        return get_object_or_404(User, pk=user_id).pk


class UserDetailView(ManageUserView):
    @extend_schema(operation_id="update_user", request=s.UserInput, responses={200: s.UserOutput})
    def put(self, request, user_id: int):
        data = validated(s.UserInput, request.data)
        user_id = self.target_id(user_id)
        return self.respond(services.update_user(actor=request.user, user_id=user_id, **data))


class AccessLinkView(ManageUserView):
    @extend_schema(
        operation_id="create_access_link", request=None, responses={201: s.AccessLinkOutput}
    )
    def post(self, request, user_id: int):
        link = services.create_access_link(actor=request.user, user_id=self.target_id(user_id))
        return Response(s.AccessLinkOutput(link).data, status=201)


class DeactivateView(ManageUserView):
    @extend_schema(
        operation_id="deactivate_user", request=s.DeactivateInput, responses={200: s.UserOutput}
    )
    def post(self, request, user_id: int):
        handovers = validated(s.DeactivateInput, request.data)["handovers"]
        destinations = {item["project_id"]: item["leader_id"] for item in handovers}
        user_id = self.target_id(user_id)
        return self.respond(
            services.deactivate_user(actor=request.user, user_id=user_id, destinations=destinations)
        )


class ReactivateView(ManageUserView):
    @extend_schema(operation_id="reactivate_user", request=None, responses={200: s.UserOutput})
    def post(self, request, user_id: int):
        user_id = self.target_id(user_id)
        return self.respond(services.reactivate_user(actor=request.user, user_id=user_id))
