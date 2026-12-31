from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.requests import validated
from apps.projects.api.views import ActivityListView
from apps.projects.models import Project

from .. import policies, selectors, services
from ..models import Comment, Task
from . import serializers as s


class TaskResponse:
    """Toda alteração devolve a tarefa completa, com as ações que passaram a valer."""

    def context(self) -> dict:
        memberships = selectors.memberships(self.request.user)
        return {"request": self.request, "memberships": memberships}

    def respond(self, task: Task, status: int = 200) -> Response:
        task = selectors.task_detail().get(pk=task.pk)
        return Response(s.TaskOutput(task, context=self.context()).data, status=status)

    def task_id(self, task_id: int) -> int:
        return get_object_or_404(Task, pk=task_id).pk


class ProjectTaskListView(TaskResponse, APIView):
    @extend_schema(operation_id="list_project_tasks", responses={200: s.ProjectTasksOutput})
    def get(self, request, project_id: int):
        """Sem paginação: o quadro precisa de todas para contar cada coluna."""
        project = get_object_or_404(Project, pk=project_id)
        context = self.context()
        member = project.pk in context["memberships"]
        output = s.ProjectTasksOutput(
            {
                "can_create": policies.can_create(request.user, project, member=member),
                "assignees": selectors.assignable(request.user, project),
                "tasks": selectors.project_tasks(project),
            },
            context=context,
        )
        return Response(output.data)

    @extend_schema(operation_id="create_task", request=s.TaskInput, responses={201: s.TaskOutput})
    def post(self, request, project_id: int):
        data = validated(s.TaskInput, request.data)
        project_id = get_object_or_404(Project, pk=project_id).pk
        task = services.create_task(actor=request.user, project_id=project_id, **data)
        return self.respond(task, status=201)


class MyTaskListView(TaskResponse, APIView):
    @extend_schema(operation_id="list_my_tasks", responses={200: s.MyTaskOutput(many=True)})
    def get(self, request):
        """Tarefas abertas da pessoa conectada. Sem paginação: a tela as agrupa por prazo."""
        tasks = selectors.my_tasks(request.user)
        return Response(s.MyTaskOutput(tasks, many=True, context=self.context()).data)


class TaskDetailView(TaskResponse, APIView):
    @extend_schema(operation_id="get_task", responses={200: s.TaskOutput})
    def get(self, request, task_id: int):
        return self.respond(get_object_or_404(Task, pk=task_id))

    @extend_schema(
        operation_id="update_task", request=s.TaskUpdateInput, responses={200: s.TaskOutput}
    )
    def put(self, request, task_id: int):
        data = validated(s.TaskUpdateInput, request.data)
        task_id = self.task_id(task_id)
        return self.respond(services.update_task(actor=request.user, task_id=task_id, **data))

    @extend_schema(operation_id="delete_task", responses={204: None})
    def delete(self, request, task_id: int):
        services.delete_task(actor=request.user, task_id=self.task_id(task_id))
        return Response(status=204)


class TaskMoveView(TaskResponse, APIView):
    @extend_schema(operation_id="move_task", request=s.TaskMoveInput, responses={200: s.TaskOutput})
    def post(self, request, task_id: int):
        data = validated(s.TaskMoveInput, request.data)
        task_id = self.task_id(task_id)
        return self.respond(services.move_task(actor=request.user, task_id=task_id, **data))


class TaskTakeView(TaskResponse, APIView):
    @extend_schema(operation_id="take_task", request=None, responses={200: s.TaskOutput})
    def post(self, request, task_id: int):
        task_id = self.task_id(task_id)
        return self.respond(services.take_task(actor=request.user, task_id=task_id))


class CommentListView(TaskResponse, APIView):
    @extend_schema(
        operation_id="add_comment", request=s.CommentInput, responses={201: s.TaskOutput}
    )
    def post(self, request, task_id: int):
        data = validated(s.CommentInput, request.data)
        task_id = self.task_id(task_id)
        task = services.add_comment(actor=request.user, task_id=task_id, **data)
        return self.respond(task, status=201)


class CommentDetailView(TaskResponse, APIView):
    def comment_id(self, comment_id: int) -> int:
        # Também some com a tarefa ou o projeto excluído.
        return get_object_or_404(Comment, pk=comment_id, task__in=Task.objects.all()).pk

    @extend_schema(
        operation_id="edit_comment", request=s.CommentInput, responses={200: s.TaskOutput}
    )
    def put(self, request, comment_id: int):
        data = validated(s.CommentInput, request.data)
        comment_id = self.comment_id(comment_id)
        return self.respond(
            services.edit_comment(actor=request.user, comment_id=comment_id, **data)
        )

    @extend_schema(operation_id="delete_comment", responses={200: s.TaskOutput})
    def delete(self, request, comment_id: int):
        comment_id = self.comment_id(comment_id)
        return self.respond(services.delete_comment(actor=request.user, comment_id=comment_id))


class TaskActivityView(ActivityListView):
    def get_queryset(self):
        task = get_object_or_404(Task, pk=self.kwargs["task_id"])
        return selectors.task_history(task)

    @extend_schema(operation_id="list_task_activity")
    def get(self, request, task_id: int):
        return self.list(request)
