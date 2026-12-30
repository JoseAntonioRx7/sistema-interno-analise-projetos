from django.conf import settings
from django.db import models


class ActivityLog(models.Model):
    """Histórico (RN-36). Só recebe registros novos: nada na aplicação edita ou apaga."""

    class Action(models.TextChoices):
        USER_INVITED = "user.invited", "Pessoa convidada"
        USER_LINK_CREATED = "user.link_created", "Link de acesso gerado"
        USER_PASSWORD_SET = "user.password_set", "Senha definida por link"
        USER_PASSWORD_CHANGED = "user.password_changed", "Senha alterada"
        USER_UPDATED = "user.updated", "Dados da conta alterados"
        USER_ROLE_CHANGED = "user.role_changed", "Perfil de acesso alterado"
        USER_DEACTIVATED = "user.deactivated", "Conta desativada"
        USER_REACTIVATED = "user.reactivated", "Conta reativada"

    # Nulo quando a ação é do próprio sistema.
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, related_name="+"
    )
    action = models.CharField(max_length=50, choices=Action)
    target_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, related_name="+"
    )
    changes = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-pk"]
        indexes = [models.Index(fields=["-created_at"], name="activity_created_at")]

    def __str__(self) -> str:
        return f"{self.action} ({self.created_at:%d/%m/%Y %H:%M})"
