from django.urls import path

from . import views

IDEA = "ideas/<int:idea_id>"

urlpatterns = [
    path("ideas", views.IdeaListView.as_view()),
    path(IDEA, views.IdeaDetailView.as_view()),
    path(f"{IDEA}/evaluate", views.evaluate),
    path(f"{IDEA}/approve", views.approve),
    path(f"{IDEA}/reject", views.reject),
    path(f"{IDEA}/convert", views.convert),
    path(f"{IDEA}/comments", views.IdeaCommentListView.as_view()),
    path(f"{IDEA}/comments/<int:comment_id>", views.IdeaCommentDetailView.as_view()),
    path(f"{IDEA}/activity", views.IdeaActivityView.as_view()),
]
