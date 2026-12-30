from django.urls import path

from .. import services
from . import serializers as s
from . import views
from .views import transition

PROJECT = "projects/<int:project_id>"

urlpatterns = [
    path("projects", views.ProjectListView.as_view()),
    path(PROJECT, views.ProjectDetailView.as_view()),
    path(f"{PROJECT}/publish", transition("publish", services.publish_project)),
    path(f"{PROJECT}/withdraw", transition("withdraw", services.withdraw_project)),
    path(f"{PROJECT}/start", transition("start", services.start_project, s.LeaderInput)),
    path(f"{PROJECT}/claim", transition("claim", services.claim_project)),
    path(
        f"{PROJECT}/assign-leader",
        transition("assign_leader", services.assign_leader, s.LeaderInput),
    ),
    path(f"{PROJECT}/release", transition("release", services.release_project, s.ReasonInput)),
    path(f"{PROJECT}/hold", transition("hold", services.hold_project, s.ReasonInput)),
    path(f"{PROJECT}/block", transition("block", services.block_project, s.ReasonInput)),
    path(f"{PROJECT}/resume", transition("resume", services.resume_project)),
    path(f"{PROJECT}/complete", transition("complete", services.complete_project)),
    path(f"{PROJECT}/reopen", transition("reopen", services.reopen_project, s.ReopenInput)),
    path(f"{PROJECT}/cancel", transition("cancel", services.cancel_project, s.ReasonInput)),
    path(
        f"{PROJECT}/reactivate",
        transition("reactivate", services.reactivate_project, s.ReasonInput),
    ),
    path(f"{PROJECT}/members", views.MemberListView.as_view()),
    path(f"{PROJECT}/members/<int:user_id>", views.MemberDetailView.as_view()),
    path(f"{PROJECT}/links", views.LinkListView.as_view()),
    path(f"{PROJECT}/links/<int:link_id>", views.LinkDetailView.as_view()),
    path(f"{PROJECT}/activity", views.ProjectActivityView.as_view()),
    path("users/<int:user_id>/led-projects", views.LedProjectsView.as_view()),
    path("categories", views.CategoryListView.as_view()),
    path("categories/<int:category_id>", views.CategoryDetailView.as_view()),
]
