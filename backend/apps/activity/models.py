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
        PROJECT_CREATED = "project.created", "Projeto criado"
        PROJECT_UPDATED = "project.updated", "Projeto editado"
        PROJECT_PUBLISHED = "project.published", "Projeto publicado"
        PROJECT_WITHDRAWN = "project.withdrawn", "Projeto recolhido para planejamento"
        PROJECT_STARTED = "project.started", "Projeto iniciado"
        PROJECT_CLAIMED = "project.claimed", "Projeto assumido"
        PROJECT_ASSIGNED = "project.assigned", "Líder designado"
        PROJECT_LEADER_CHANGED = "project.leader_changed", "Líder trocado"
        PROJECT_RELEASED = "project.released", "Projeto devolvido"
        PROJECT_HELD = "project.held", "Projeto em espera"
        PROJECT_BLOCKED = "project.blocked", "Projeto bloqueado"
        PROJECT_RESUMED = "project.resumed", "Projeto retomado"
        PROJECT_COMPLETED = "project.completed", "Projeto concluído"
        PROJECT_REOPENED = "project.reopened", "Projeto reaberto"
        PROJECT_CANCELLED = "project.cancelled", "Projeto cancelado"
        PROJECT_REACTIVATED = "project.reactivated", "Projeto reativado"
        PROJECT_DELETED = "project.deleted", "Projeto excluído"
        PROJECT_MEMBER_ADDED = "project.member_added", "Colaborador adicionado"
        PROJECT_MEMBER_REMOVED = "project.member_removed", "Colaborador removido"
        PROJECT_LINK_ADDED = "project.link_added", "Link adicionado"
        PROJECT_LINK_REMOVED = "project.link_removed", "Link removido"
        TASK_CREATED = "task.created", "Tarefa criada"
        TASK_UPDATED = "task.updated", "Tarefa editada"
        TASK_TAKEN = "task.taken", "Tarefa assumida"
        TASK_MOVED = "task.moved", "Status da tarefa alterado"
        TASK_COMPLETED = "task.completed", "Tarefa concluída"
        TASK_REOPENED = "task.reopened", "Tarefa reaberta"
        TASK_DELETED = "task.deleted", "Tarefa excluída"
        TASKS_UNASSIGNED = "task.unassigned", "Tarefas sem responsável"
        TASK_COMMENTED = "task.commented", "Tarefa comentada"
        TASK_COMMENT_EDITED = "task.comment_edited", "Comentário editado"
        TASK_COMMENT_DELETED = "task.comment_deleted", "Comentário excluído"
        IDEA_CREATED = "idea.created", "Ideia registrada"
        IDEA_UPDATED = "idea.updated", "Ideia editada"
        IDEA_EVALUATION_STARTED = "idea.evaluation_started", "Ideia em avaliação"
        IDEA_APPROVED = "idea.approved", "Ideia aprovada"
        IDEA_REJECTED = "idea.rejected", "Ideia rejeitada"
        IDEA_CONVERTED = "idea.converted", "Ideia convertida em projeto"
        IDEA_DELETED = "idea.deleted", "Ideia excluída"
        IDEA_COMMENTED = "idea.commented", "Ideia comentada"
        IDEA_COMMENT_EDITED = "idea.comment_edited", "Comentário da ideia editado"
        IDEA_COMMENT_DELETED = "idea.comment_deleted", "Comentário da ideia excluído"
        CATEGORY_CREATED = "category.created", "Categoria criada"
        CATEGORY_UPDATED = "category.updated", "Categoria alterada"

    # Nulo quando a ação é do próprio sistema.
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, related_name="+"
    )
    action = models.CharField(max_length=50, choices=Action)
    target_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, related_name="+"
    )
    project = models.ForeignKey(
        "projects.Project", on_delete=models.PROTECT, null=True, related_name="+"
    )
    task = models.ForeignKey("tasks.Task", on_delete=models.PROTECT, null=True, related_name="+")
    idea = models.ForeignKey("ideas.Idea", on_delete=models.PROTECT, null=True, related_name="+")
    changes = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-pk"]
        indexes = [
            models.Index(fields=["-created_at"], name="activity_created_at"),
            models.Index(fields=["project", "-created_at"], name="activity_project_created"),
        ]

    def __str__(self) -> str:
        return f"{self.action} ({self.created_at:%d/%m/%Y %H:%M})"
