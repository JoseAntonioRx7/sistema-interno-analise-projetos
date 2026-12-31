from django.db.models import Prefetch, Q, QuerySet

from apps.activity.models import ActivityLog
from apps.comments.models import Comment

from .models import Idea


def list_ideas(*, search: str = "", status: str = "") -> QuerySet[Idea]:
    """Das mais recentes às mais antigas."""
    ideas = Idea.objects.select_related("author")
    if search:
        ideas = ideas.filter(
            Q(title__unaccent__icontains=search) | Q(author__full_name__unaccent__icontains=search)
        )
    return ideas.filter(status=status) if status else ideas


def idea_detail() -> QuerySet[Idea]:
    comments = Comment.objects.select_related("author")
    return Idea.objects.select_related(
        "author", "category", "evaluated_by", "project"
    ).prefetch_related(Prefetch("comments", comments))


def idea_history(idea: Idea) -> QuerySet[ActivityLog]:
    return ActivityLog.objects.filter(idea=idea).select_related("actor", "target_user", "idea")
