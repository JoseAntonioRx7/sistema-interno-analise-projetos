import os
import subprocess
import sys

import pytest
from django.conf import settings

GOOD_ENV = {
    "DJANGO_SECRET_KEY": "k7" * 30,
    "DJANGO_ALLOWED_HOSTS": "projetos.demo.local",
    "POSTGRES_DB": "x",
    "POSTGRES_USER": "x",
    "POSTGRES_PASSWORD": "x",
    "POSTGRES_HOST": "x",
}


def load_production(env):
    """Importa a configuração em outro processo, com o ambiente controlado."""
    system = {k: v for k, v in os.environ.items() if not k.startswith(("DJANGO_", "POSTGRES_"))}
    return subprocess.run(
        [sys.executable, "-c", "import config.settings.prod"],
        cwd=settings.BACKEND_DIR,
        env=system | env,
        capture_output=True,
        text=True,
    )


def test_production_starts_with_complete_environment():
    result = load_production(GOOD_ENV)
    assert result.returncode == 0, result.stderr


@pytest.mark.parametrize("missing", sorted(GOOD_ENV))
def test_production_refuses_missing_variable(missing):
    result = load_production({k: v for k, v in GOOD_ENV.items() if k != missing})
    assert result.returncode != 0
    assert missing in result.stderr


def test_production_refuses_development_key():
    result = load_production(GOOD_ENV | {"DJANGO_SECRET_KEY": "somente-desenvolvimento" * 5})
    assert result.returncode != 0
    assert "DJANGO_SECRET_KEY" in result.stderr
