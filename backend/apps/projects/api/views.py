from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework.generics import ListAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.api.views import CanManageUsers
from apps.accounts.models import User
from apps.core.pagination import Pagination
from apps.core.requests import validated

from .. import selectors, services
from ..models import Category, Project, ProjectLink, ProjectMember
from . import serializers as s


class ProjectResponse:
    """Toda alteração devolve o projeto completo, com as ações que passaram a valer."""

    def respond(self, project: Project, status: int = 200) -> Response:
        project = selectors.project_detail().get(pk=project.pk)
        output = s.ProjectOutput(project, context={"request": self.request})
        return Response(output.data, status=status)

    def project_id(self, project_id: int) -> int:
        return get_object_or_404(Project, pk=project_id).pk


class ProjectListView(ProjectResponse, ListAPIView):
    serializer_class = s.ProjectSummaryOutput
    pagination_class = Pagination

    def get_queryset(self):
        filters = validated(s.ProjectFilters, self.request.query_params)
        return selectors.list_projects(viewer=self.request.user, **filters)

    @extend_schema(operation_id="list_projects", parameters=[s.ProjectFilters])
    def get(self, request):
        return self.list(request)

    @extend_schema(
        operation_id="create_project", request=s.ProjectInput, responses={201: s.ProjectOutput}
    )
    def post(self, request):
        data = validated(s.ProjectInput, request.data)
        return self.respond(services.create_project(actor=request.user, **data), status=201)


class ProjectDetailView(ProjectResponse, APIView):
    @extend_schema(operation_id="get_project", responses={200: s.ProjectOutput})
    def get(self, request, project_id: int):
        return self.respond(get_object_or_404(Project, pk=project_id))

    @extend_schema(
        operation_id="update_project",
        request=s.ProjectUpdateInput,
        responses={200: s.ProjectOutput},
    )
    def put(self, request, project_id: int):
        data = validated(s.ProjectUpdateInput, request.data)
        project_id = self.project_id(project_id)
        return self.respond(
            services.update_project(actor=request.user, project_id=project_id, **data)
        )

    @extend_schema(operation_id="delete_project", responses={204: None})
    def delete(self, request, project_id: int):
        services.delete_project(actor=request.user, project_id=self.project_id(project_id))
        return Response(status=204)


def transition(name: str, service, body=None):
    """Cria a rota de uma ação. Cada uma tem endereço, permissão e registro próprios."""

    class TransitionView(ProjectResponse, APIView):
        @extend_schema(
            operation_id=f"{name}_project", request=body, responses={200: s.ProjectOutput}
        )
        def post(self, request, project_id: int):
            data = validated(body, request.data) if body else {}
            project_id = self.project_id(project_id)
            return self.respond(service(actor=request.user, project_id=project_id, **data))

    return TransitionView.as_view()


class MemberListView(ProjectResponse, APIView):
    @extend_schema(
        operation_id="add_project_member",
        request=s.MemberInput,
        responses={201: s.ProjectOutput},
    )
    def post(self, request, project_id: int):
        data = validated(s.MemberInput, request.data)
        project_id = self.project_id(project_id)
        project = services.add_member(actor=request.user, project_id=project_id, **data)
        return self.respond(project, status=201)


class MemberDetailView(ProjectResponse, APIView):
    @extend_schema(operation_id="remove_project_member", responses={200: s.ProjectOutput})
    def delete(self, request, project_id: int, user_id: int):
        project_id = self.project_id(project_id)
        get_object_or_404(ProjectMember, project=project_id, user=user_id)
        return self.respond(
            services.remove_member(actor=request.user, project_id=project_id, user_id=user_id)
        )


class LinkListView(ProjectResponse, APIView):
    @extend_schema(
        operation_id="add_project_link",
        request=s.ProjectLinkInput,
        responses={201: s.ProjectOutput},
    )
    def post(self, request, project_id: int):
        data = validated(s.ProjectLinkInput, request.data)
        project_id = self.project_id(project_id)
        project = services.add_link(actor=request.user, project_id=project_id, **data)
        return self.respond(project, status=201)


class LinkDetailView(ProjectResponse, APIView):
    @extend_schema(operation_id="remove_project_link", responses={200: s.ProjectOutput})
    def delete(self, request, project_id: int, link_id: int):
        project_id = self.project_id(project_id)
        get_object_or_404(ProjectLink, project=project_id, pk=link_id)
        return self.respond(
            services.remove_link(actor=request.user, project_id=project_id, link_id=link_id)
        )


class ActivityListView(ListAPIView):
    """Base do histórico de um projeto, de uma tarefa ou de uma ideia."""

    serializer_class = s.ActivityOutput
    pagination_class = Pagination

    def paginate_queryset(self, queryset):
        page = super().paginate_queryset(queryset)
        # O histórico guarda só o código da pessoa anterior, para não reter nomes (LGPD).
        self.people = User.objects.in_bulk({s.previous_person_id(log) for log in page} - {None})
        return page

    def get_serializer_context(self):
        return super().get_serializer_context() | {"people": getattr(self, "people", {})}


class ProjectActivityView(ActivityListView):
    def get_queryset(self):
        project = get_object_or_404(Project, pk=self.kwargs["project_id"])
        return selectors.project_history(project)

    @extend_schema(operation_id="list_project_activity")
    def get(self, request, project_id: int):
        return self.list(request)


class OpenWorkView(APIView):
    """O que fica para trás se a conta for desativada. Sem paginação: todos são exigidos."""

    permission_classes = [IsAuthenticated, CanManageUsers]

    @extend_schema(operation_id="get_open_work", responses={200: s.OpenWorkOutput})
    def get(self, request, user_id: int):
        user = get_object_or_404(User, pk=user_id)
        output = s.OpenWorkOutput(
            {
                "projects": selectors.led_projects(user.pk),
                "open_tasks": user.assigned_tasks.open().count(),
            }
        )
        return Response(output.data)


class CategoryListView(APIView):
    """Sem paginação: são poucas, e o formulário precisa de todas."""

    @extend_schema(operation_id="list_categories", responses={200: s.CategoryOutput(many=True)})
    def get(self, request):
        return Response(s.CategoryOutput(Category.objects.all(), many=True).data)

    @extend_schema(
        operation_id="create_category", request=s.CategoryInput, responses={201: s.CategoryOutput}
    )
    def post(self, request):
        data = validated(s.CategoryInput, request.data)
        category = services.create_category(actor=request.user, **data)
        return Response(s.CategoryOutput(category).data, status=201)


class CategoryDetailView(APIView):
    @extend_schema(
        operation_id="update_category",
        request=s.CategoryUpdateInput,
        responses={200: s.CategoryOutput},
    )
    def put(self, request, category_id: int):
        data = validated(s.CategoryUpdateInput, request.data)
        category_id = get_object_or_404(Category, pk=category_id).pk
        category = services.update_category(actor=request.user, category_id=category_id, **data)
        return Response(s.CategoryOutput(category).data)
