from django.conf import settings
from django.db import models
from django.db.models import Q


class ActiveComments(models.Manager):
    def get_queryset(self):
        return super().get_queryset().filter(deleted_at=None)


class Comment(models.Model):
    """Pertence a uma tarefa ou a uma ideia, nunca às duas."""

    task = models.ForeignKey(
        "tasks.Task", on_delete=models.PROTECT, null=True, related_name="comments"
    )
    idea = models.ForeignKey(
        "ideas.Idea", on_delete=models.PROTECT, null=True, related_name="comments"
    )
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    body = models.TextField("comentário", max_length=5000)
    created_at = models.DateTimeField(auto_now_add=True)
    edited_at = models.DateTimeField(null=True, blank=True)
    deleted_at = models.DateTimeField(null=True, blank=True)

    objects = ActiveComments()

    class Meta:
        verbose_name = "comentário"
        ordering = ["pk"]
        constraints = [
            models.CheckConstraint(
                condition=Q(task__isnull=False, idea=None) | Q(task=None, idea__isnull=False),
                name="comment_has_one_target",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.author} em {self.task or self.idea}"
