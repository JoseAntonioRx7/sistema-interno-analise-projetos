from django.conf import settings
from django.db import models
from django.db.models import Q


class ActiveIdeas(models.Manager):
    def get_queryset(self):
        return super().get_queryset().filter(deleted_at=None)


class Idea(models.Model):
    class Status(models.TextChoices):
        NEW = "new", "Nova ideia"
        IN_REVIEW = "in_review", "Em avaliação"
        APPROVED = "approved", "Aprovada"
        REJECTED = "rejected", "Rejeitada"
        CONVERTED = "converted", "Convertida em projeto"

    class Potential(models.TextChoices):
        LOW = "low", "Baixo"
        MEDIUM = "medium", "Médio"
        HIGH = "high", "Alto"

    title = models.CharField("nome", max_length=150)
    # Descrição e solução viram juntas a descrição do projeto, que aceita 5000 caracteres.
    description = models.TextField("descrição", max_length=2400)
    problem = models.TextField("problema identificado", max_length=2000)
    proposed_solution = models.TextField("solução proposta", max_length=2400, blank=True)
    expected_benefits = models.TextField("benefícios esperados", max_length=2000, blank=True)
    category = models.ForeignKey(
        "projects.Category", on_delete=models.PROTECT, null=True, blank=True, related_name="+"
    )

    # Só mudam por uma ação de services.py.
    status = models.CharField(max_length=20, choices=Status, default=Status.NEW)
    potential = models.CharField("potencial", max_length=10, choices=Potential, blank=True)
    evaluated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
    )
    evaluated_at = models.DateTimeField(null=True, blank=True)
    decision_reason = models.TextField("justificativa", max_length=1000, blank=True)

    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+")
    version = models.PositiveIntegerField(default=1)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    deleted_at = models.DateTimeField(null=True, blank=True)

    objects = ActiveIdeas()

    class Meta:
        verbose_name = "ideia"
        ordering = ["-created_at", "-pk"]
        indexes = [
            models.Index(
                fields=["status", "-created_at"],
                condition=Q(deleted_at=None),
                name="idea_status_created",
            ),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(status__in=["new", "in_review", "approved", "rejected", "converted"]),
                name="idea_status_valid",
            ),
            models.CheckConstraint(
                condition=Q(potential__in=["", "low", "medium", "high"]),
                name="idea_potential_valid",
            ),
            models.CheckConstraint(
                condition=Q(
                    status__in=["approved", "rejected", "converted"],
                    evaluated_by__isnull=False,
                    evaluated_at__isnull=False,
                )
                | Q(status__in=["new", "in_review"], evaluated_by=None, evaluated_at=None),
                name="idea_only_decided_has_evaluator",
            ),
            models.CheckConstraint(
                condition=~Q(status__in=["approved", "converted"]) | ~Q(potential=""),
                name="idea_approved_has_potential",
            ),
            models.CheckConstraint(
                condition=(Q(status="rejected") & ~Q(decision_reason=""))
                | (~Q(status="rejected") & Q(decision_reason="")),
                name="idea_only_rejected_has_reason",
            ),
        ]

    def __str__(self) -> str:
        return self.title
