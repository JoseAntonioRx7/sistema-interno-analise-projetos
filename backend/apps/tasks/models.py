from django.conf import settings
from django.db import models
from django.db.models import F, Q
from django.utils import timezone

from apps.projects.models import Project


class ActiveTasks(models.Manager):
    """Esconde as excluídas e as de projetos excluídos (RN-12, RN-22)."""

    def get_queryset(self):
        return super().get_queryset().filter(deleted_at=None, project__deleted_at=None)

    def open(self):
        return self.exclude(status=Task.Status.DONE)


class Task(models.Model):
    class Status(models.TextChoices):
        TODO = "todo", "A fazer"
        IN_PROGRESS = "in_progress", "Em andamento"
        IN_REVIEW = "in_review", "Em revisão"
        BLOCKED = "blocked", "Bloqueada"
        DONE = "done", "Concluída"

    project = models.ForeignKey(Project, on_delete=models.PROTECT, related_name="tasks")
    title = models.CharField("título", max_length=150)
    description = models.TextField("descrição", max_length=5000, blank=True)
    status = models.CharField(max_length=20, choices=Status, default=Status.TODO)
    priority = models.CharField(
        "prioridade", max_length=10, choices=Project.Priority, default=Project.Priority.MEDIUM
    )
    # Precisa ser líder ou colaborador do projeto (RN-20). services.py confere.
    assignee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="assigned_tasks",
    )

    start_date = models.DateField("início previsto", null=True, blank=True)
    due_date = models.DateField("prazo", null=True, blank=True)
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    # Conta edições. Serve para recusar a gravação sobre dados antigos (RN-38).
    version = models.PositiveIntegerField(default=1)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    deleted_at = models.DateTimeField(null=True, blank=True)

    objects = ActiveTasks()

    class Meta:
        verbose_name = "tarefa"
        ordering = ["pk"]
        indexes = [
            models.Index(
                fields=["project", "status"],
                condition=Q(deleted_at=None),
                name="task_project_status",
            ),
            models.Index(
                fields=["assignee", "due_date"],
                condition=Q(deleted_at=None) & ~Q(status="done"),
                name="task_open_by_assignee",
            ),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(status__in=["todo", "in_progress", "in_review", "blocked", "done"]),
                name="task_status_valid",
            ),
            models.CheckConstraint(
                condition=Q(priority__in=["low", "medium", "high", "critical"]),
                name="task_priority_valid",
            ),
            models.CheckConstraint(
                condition=Q(status="done", completed_at__isnull=False)
                | (~Q(status="done") & Q(completed_at=None)),
                name="task_only_done_has_completion",
            ),
            models.CheckConstraint(
                condition=Q(due_date__gte=F("start_date")) | Q(due_date=None) | Q(start_date=None),
                name="task_due_after_start",
                violation_error_message="O prazo não pode ser anterior ao início previsto.",
            ),
        ]

    def __str__(self) -> str:
        return self.title

    @property
    def days_late(self) -> int:
        """Mesma regra dos projetos (RN-15): calculado, e o dia do prazo ainda está em dia."""
        if self.status == self.Status.DONE or self.project.is_closed or self.due_date is None:
            return 0
        return max(0, (timezone.localdate() - self.due_date).days)


class ActiveComments(models.Manager):
    def get_queryset(self):
        return super().get_queryset().filter(deleted_at=None)


class Comment(models.Model):
    task = models.ForeignKey(Task, on_delete=models.PROTECT, related_name="comments")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    body = models.TextField("comentário", max_length=5000)
    created_at = models.DateTimeField(auto_now_add=True)
    edited_at = models.DateTimeField(null=True, blank=True)
    deleted_at = models.DateTimeField(null=True, blank=True)

    objects = ActiveComments()

    class Meta:
        verbose_name = "comentário"
        ordering = ["pk"]

    def __str__(self) -> str:
        return f"{self.author} em {self.task}"
