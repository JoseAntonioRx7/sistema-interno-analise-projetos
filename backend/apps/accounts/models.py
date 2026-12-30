from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower


class UserManager(BaseUserManager):
    """O e-mail é sempre gravado em minúsculas; a restrição do banco recusa o contrário."""

    def create_user(self, email: str, full_name: str, password: str | None = None, **extra):
        # Sem senha, a conta fica sem acesso até a pessoa usar o link de convite (RN-32).
        user = self.model(email=email.strip().lower(), full_name=full_name.strip(), **extra)
        user.set_password(password)
        user.full_clean()
        user.save(using=self._db)
        return user

    def create_superuser(self, email: str, full_name: str, password: str | None = None, **extra):
        """Usado por `manage.py createsuperuser` para criar o primeiro Administrador."""
        return self.create_user(email, full_name, password, role=User.Role.ADMIN, **extra)

    def get_by_natural_key(self, email: str):
        return self.get(email=email.strip().lower())


class User(AbstractBaseUser):
    class Role(models.TextChoices):
        ADMIN = "admin", "Administrador"
        COORDINATOR = "coordinator", "Coordenador"
        MEMBER = "member", "Integrante"
        VIEWER = "viewer", "Visualizador"

    class Status(models.TextChoices):
        """Situação da conta. É calculada; não há coluna para ela."""

        INVITED = "invited", "Convite pendente"
        ACTIVE = "active", "Ativa"
        INACTIVE = "inactive", "Desativada"

    email = models.EmailField(
        "e-mail", unique=True, error_messages={"unique": "Já existe uma conta com este e-mail."}
    )
    full_name = models.CharField("nome completo", max_length=150)
    role = models.CharField("perfil", max_length=20, choices=Role, default=Role.MEMBER)
    is_active = models.BooleanField("ativo", default=True)
    # Aumenta a cada link gerado, o que invalida os anteriores (RN-40).
    access_link_version = models.PositiveIntegerField(default=0, editable=False)
    anonymized_at = models.DateTimeField("anonimizado em", null=True, blank=True, editable=False)
    created_at = models.DateTimeField("criado em", auto_now_add=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    EMAIL_FIELD = "email"
    REQUIRED_FIELDS = ["full_name"]

    class Meta:
        verbose_name = "usuário"
        verbose_name_plural = "usuários"
        ordering = ["full_name"]
        constraints = [
            models.CheckConstraint(condition=Q(email=Lower("email")), name="user_email_lowercase"),
            models.CheckConstraint(
                condition=Q(role__in=["admin", "coordinator", "member", "viewer"]),
                name="user_role_valid",
            ),
        ]

    def __str__(self) -> str:
        return self.full_name

    @property
    def status(self) -> Status:
        if not self.is_active:
            return self.Status.INACTIVE
        return self.Status.ACTIVE if self.has_usable_password() else self.Status.INVITED
