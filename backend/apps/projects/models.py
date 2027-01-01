from django.conf import settings
from django.core.validators import URLValidator
from django.db import models
from django.db.models import F, Q
from django.db.models.functions import Lower
from django.utils import timezone


class Category(models.Model):
    name = models.CharField("nome", max_length=60)
    is_active = models.BooleanField("ativa", default=True)

    class Meta:
        verbose_name = "categoria"
        ordering = [Lower("name")]
        constraints = [models.UniqueConstraint(Lower("name"), name="category_name_unique")]

    def __str__(self) -> str:
        return self.name


class ActiveProjects(models.Manager):
    """Esconde os excluídos, para que nenhuma consulta precise se lembrar do filtro."""

    def get_queryset(self):
        return super().get_queryset().filter(deleted_at=None)


class Project(models.Model):
    class Status(models.TextChoices):
        PLANNING = "planning", "Em planejamento"
        AVAILABLE = "available", "Disponível"
        IN_PROGRESS = "in_progress", "Em andamento"
        ON_HOLD = "on_hold", "Em espera"
        BLOCKED = "blocked", "Bloqueado"
        COMPLETED = "completed", "Concluído"
        CANCELLED = "cancelled", "Cancelado"

    class Priority(models.TextChoices):
        LOW = "low", "Baixa"
        MEDIUM = "medium", "Média"
        HIGH = "high", "Alta"
        CRITICAL = "critical", "Crítica"

    # Sem líder / com líder e já iniciado / encerrado, em modo leitura (RN-02, RN-11).
    WITHOUT_LEADER = [Status.PLANNING, Status.AVAILABLE]
    RUNNING = [Status.IN_PROGRESS, Status.ON_HOLD, Status.BLOCKED]
    CLOSED = [Status.COMPLETED, Status.CANCELLED]
    NEEDS_REASON = [Status.ON_HOLD, Status.BLOCKED, Status.CANCELLED]

    name = models.CharField("nome", max_length=150)
    objective = models.TextField("objetivo", max_length=2000)
    problem = models.TextField("problema", max_length=2000, blank=True)
    description = models.TextField("descrição", max_length=5000, blank=True)
    notes = models.TextField("observações", max_length=5000, blank=True)
    category = models.ForeignKey(
        Category, on_delete=models.PROTECT, null=True, blank=True, related_name="projects"
    )
    priority = models.CharField(
        "prioridade", max_length=10, choices=Priority, default=Priority.MEDIUM
    )

    # Só mudam por uma ação de services.py (RN-03).
    status = models.CharField(max_length=20, choices=Status, default=Status.PLANNING)
    status_reason = models.TextField(max_length=1000, blank=True)
    status_changed_at = models.DateTimeField(default=timezone.now)
    leader = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="led_projects",
    )

    planned_start = models.DateField("início previsto", null=True, blank=True)
    planned_end = models.DateField("prazo", null=True, blank=True)
    baseline_end = models.DateField("prazo original", null=True, blank=True)
    actual_start = models.DateField("início", null=True, blank=True)
    actual_end = models.DateField("conclusão", null=True, blank=True)

    # Uma ideia gera no máximo um projeto (RN-28).
    source_idea = models.OneToOneField(
        "ideas.Idea", on_delete=models.PROTECT, null=True, blank=True, related_name="project"
    )

    # Conta edições do cadastro. Serve para recusar a gravação sobre dados antigos (RN-38).
    version = models.PositiveIntegerField(default=1)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    deleted_at = models.DateTimeField(null=True, blank=True)

    objects = ActiveProjects()

    class Meta:
        verbose_name = "projeto"
        ordering = ["name", "pk"]
        indexes = [
            models.Index(
                fields=["status", "planned_end"],
                condition=Q(deleted_at=None),
                name="project_status_end",
            ),
            models.Index(
                fields=["leader", "status"],
                condition=Q(deleted_at=None),
                name="project_leader_status",
            ),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(
                    status__in=[
                        "planning",
                        "available",
                        "in_progress",
                        "on_hold",
                        "blocked",
                        "completed",
                        "cancelled",
                    ]
                ),
                name="project_status_valid",
            ),
            models.CheckConstraint(
                condition=Q(priority__in=["low", "medium", "high", "critical"]),
                name="project_priority_valid",
            ),
            models.CheckConstraint(
                condition=~Q(status__in=["planning", "available"]) | Q(leader=None),
                name="project_unstarted_has_no_leader",
            ),
            models.CheckConstraint(
                condition=~Q(status__in=["in_progress", "on_hold", "blocked", "completed"])
                | Q(leader__isnull=False, actual_start__isnull=False),
                name="project_started_has_leader_and_start",
            ),
            models.CheckConstraint(
                condition=Q(status="completed", actual_end__isnull=False)
                | (~Q(status="completed") & Q(actual_end=None)),
                name="project_only_completed_has_end",
            ),
            models.CheckConstraint(
                condition=~Q(status__in=["on_hold", "blocked", "cancelled"]) | ~Q(status_reason=""),
                name="project_stopped_has_reason",
            ),
            models.CheckConstraint(
                condition=Q(planned_end__gte=F("planned_start"))
                | Q(planned_end=None)
                | Q(planned_start=None),
                name="project_planned_end_after_start",
                violation_error_message="O prazo não pode ser anterior ao início previsto.",
            ),
            models.CheckConstraint(
                condition=Q(actual_end__gte=F("actual_start"))
                | Q(actual_end=None)
                | Q(actual_start=None),
                name="project_actual_end_after_start",
            ),
        ]

    def __str__(self) -> str:
        return self.name

    @property
    def is_closed(self) -> bool:
        return self.status in self.CLOSED

    @property
    def days_left(self) -> int | None:
        """Dias até o prazo, negativo depois dele. Nulo sem prazo ou com o projeto encerrado."""
        if self.is_closed or self.planned_end is None:
            return None
        return (self.planned_end - timezone.localdate()).days

    @property
    def days_late(self) -> int:
        """RN-15: calculado, nunca gravado. O dia do prazo ainda está em dia."""
        return max(0, -(self.days_left or 0))

    @property
    def days_in_status(self) -> int:
        return (timezone.localdate() - timezone.localdate(self.status_changed_at)).days

    @property
    def elapsed_percent(self) -> int | None:
        """Quanto do prazo já passou, para comparar com o progresso (UX-01)."""
        if self.status not in self.RUNNING or self.planned_end is None:
            return None
        total = (self.planned_end - self.actual_start).days
        elapsed = (timezone.localdate() - self.actual_start).days
        return 100 if elapsed >= total else elapsed * 100 // total


class ProjectMember(models.Model):
    """Colaborador. O líder fica em Project.leader e não se repete aqui (RN-01)."""

    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="members")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="project_memberships"
    )
    added_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["user__full_name", "pk"]
        constraints = [
            models.UniqueConstraint(fields=["project", "user"], name="project_member_unique")
        ]

    def __str__(self) -> str:
        return f"{self.user} em {self.project}"


class ProjectLink(models.Model):
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="links")
    title = models.CharField("título", max_length=120)
    url = models.URLField(
        "endereço",
        max_length=2000,
        validators=[
            URLValidator(
                schemes=["http", "https"],
                message="Informe um endereço completo, começando com http:// ou https://.",
            )
        ],
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["pk"]
        constraints = [
            # Um endereço "javascript:" viraria código executado por quem clicasse.
            models.CheckConstraint(
                condition=Q(url__iregex=r"^https?://"), name="project_link_is_http"
            )
        ]

    def __str__(self) -> str:
        return self.title
