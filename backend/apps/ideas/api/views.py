from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework.generics import ListAPIView
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.comments.api.serializers import CommentInput
from apps.core.pagination import Pagination
from apps.core.requests import validated
from apps.projects.api.serializers import ReasonInput
from apps.projects.api.views import ActivityListView

from .. import selectors, services
from ..models import Idea
from . import serializers as s


class IdeaResponse:
    """Toda alteração devolve a ideia completa, com as ações que passaram a valer."""

    def respond(self, idea: Idea, status: int = 200) -> Response:
        idea = selectors.idea_detail().get(pk=idea.pk)
        return Response(s.IdeaOutput(idea, context={"request": self.request}).data, status=status)

    def idea_id(self, idea_id: int) -> int:
        return get_object_or_404(Idea, pk=idea_id).pk


class IdeaListView(IdeaResponse, ListAPIView):
    serializer_class = s.IdeaSummaryOutput
    pagination_class = Pagination

    def get_queryset(self):
        return selectors.list_ideas(**validated(s.IdeaFilters, self.request.query_params))

    @extend_schema(operation_id="list_ideas", parameters=[s.IdeaFilters])
    def get(self, request):
        return self.list(request)

    @extend_schema(operation_id="create_idea", request=s.IdeaInput, responses={201: s.IdeaOutput})
    def post(self, request):
        data = validated(s.IdeaInput, request.data)
        return self.respond(services.create_idea(actor=request.user, **data), status=201)


class IdeaDetailView(IdeaResponse, APIView):
    @extend_schema(operation_id="get_idea", responses={200: s.IdeaOutput})
    def get(self, request, idea_id: int):
        return self.respond(get_object_or_404(Idea, pk=idea_id))

    @extend_schema(
        operation_id="update_idea", request=s.IdeaUpdateInput, responses={200: s.IdeaOutput}
    )
    def put(self, request, idea_id: int):
        data = validated(s.IdeaUpdateInput, request.data)
        idea_id = self.idea_id(idea_id)
        return self.respond(services.update_idea(actor=request.user, idea_id=idea_id, **data))

    @extend_schema(operation_id="delete_idea", responses={204: None})
    def delete(self, request, idea_id: int):
        services.delete_idea(actor=request.user, idea_id=self.idea_id(idea_id))
        return Response(status=204)


def action(name: str, service, body=None):
    """Cria a rota de uma ação da avaliação, como nas mudanças de status dos projetos."""

    class IdeaActionView(IdeaResponse, APIView):
        @extend_schema(operation_id=f"{name}_idea", request=body, responses={200: s.IdeaOutput})
        def post(self, request, idea_id: int):
            data = validated(body, request.data) if body else {}
            idea_id = self.idea_id(idea_id)
            return self.respond(service(actor=request.user, idea_id=idea_id, **data))

    return IdeaActionView.as_view()


evaluate = action("evaluate", services.evaluate_idea)
approve = action("approve", services.approve_idea, s.ApproveInput)
reject = action("reject", services.reject_idea, ReasonInput)
convert = action("convert", services.convert_idea, s.ConvertInput)


class IdeaCommentListView(IdeaResponse, APIView):
    @extend_schema(
        operation_id="add_idea_comment", request=CommentInput, responses={201: s.IdeaOutput}
    )
    def post(self, request, idea_id: int):
        data = validated(CommentInput, request.data)
        idea_id = self.idea_id(idea_id)
        idea = services.add_comment(actor=request.user, idea_id=idea_id, **data)
        return self.respond(idea, status=201)


class IdeaCommentDetailView(IdeaResponse, APIView):
    @extend_schema(
        operation_id="edit_idea_comment", request=CommentInput, responses={200: s.IdeaOutput}
    )
    def put(self, request, idea_id: int, comment_id: int):
        data = validated(CommentInput, request.data)
        ids = {"idea_id": self.idea_id(idea_id), "comment_id": comment_id}
        return self.respond(services.edit_comment(actor=request.user, **ids, **data))

    @extend_schema(operation_id="delete_idea_comment", responses={200: s.IdeaOutput})
    def delete(self, request, idea_id: int, comment_id: int):
        ids = {"idea_id": self.idea_id(idea_id), "comment_id": comment_id}
        return self.respond(services.delete_comment(actor=request.user, **ids))


class IdeaActivityView(ActivityListView):
    def get_queryset(self):
        return selectors.idea_history(get_object_or_404(Idea, pk=self.kwargs["idea_id"]))

    @extend_schema(operation_id="list_idea_activity")
    def get(self, request, idea_id: int):
        return self.list(request)
