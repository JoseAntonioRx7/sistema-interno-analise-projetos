import pytest
from django.contrib.auth import authenticate
from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.db import IntegrityError, transaction

from apps.accounts.models import User

pytestmark = pytest.mark.django_db

PASSWORD = "uma-senha-longa-de-teste"


def create(email="ana@demo.local", **kwargs):
    return User.objects.create_user(email, "Ana Demo", **kwargs)


def test_email_is_stored_in_lowercase():
    assert create(" Ana@Demo.Local ").email == "ana@demo.local"


def test_login_ignores_email_case():
    user = create(password=PASSWORD)
    assert authenticate(username="ANA@demo.local", password=PASSWORD) == user


def test_same_email_with_other_case_is_refused():
    create()
    with pytest.raises(ValidationError):
        create("ANA@demo.local")


def test_database_refuses_uppercase_email_even_without_validation():
    user = create()
    with pytest.raises(IntegrityError), transaction.atomic():
        User.objects.filter(pk=user.pk).update(email="Ana@demo.local")


def test_database_refuses_unknown_role():
    user = create()
    with pytest.raises(IntegrityError), transaction.atomic():
        User.objects.filter(pk=user.pk).update(role="dono")


def test_new_user_is_member_without_usable_password():
    user = create()
    assert user.role == User.Role.MEMBER
    assert not user.has_usable_password()


def test_inactive_user_cannot_authenticate():
    create(password=PASSWORD, is_active=False)
    assert authenticate(username="ana@demo.local", password=PASSWORD) is None


def test_createsuperuser_creates_the_first_admin(monkeypatch):
    monkeypatch.setenv("DJANGO_SUPERUSER_PASSWORD", PASSWORD)
    call_command(
        "createsuperuser", interactive=False, email="Chefe@demo.local", full_name="Chefe Demo"
    )
    user = User.objects.get(email="chefe@demo.local")
    assert user.role == User.Role.ADMIN
    assert user.check_password(PASSWORD)
