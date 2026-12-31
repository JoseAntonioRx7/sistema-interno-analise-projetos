from django.urls import path

from . import views

TASK = "tasks/<int:task_id>"

urlpatterns = [
    path("projects/<int:project_id>/tasks", views.ProjectTaskListView.as_view()),
    path("tasks", views.MyTaskListView.as_view()),
    path(TASK, views.TaskDetailView.as_view()),
    path(f"{TASK}/move", views.TaskMoveView.as_view()),
    path(f"{TASK}/take", views.TaskTakeView.as_view()),
    path(f"{TASK}/comments", views.TaskCommentListView.as_view()),
    path(f"{TASK}/comments/<int:comment_id>", views.TaskCommentDetailView.as_view()),
    path(f"{TASK}/activity", views.TaskActivityView.as_view()),
]
