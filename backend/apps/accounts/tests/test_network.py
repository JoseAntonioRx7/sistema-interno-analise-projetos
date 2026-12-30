import pytest
from django.test import RequestFactory

from apps.accounts.network import client_ip_behind_proxy


@pytest.mark.parametrize(
    ("forwarded", "expected"),
    [
        ("203.0.113.7", "203.0.113.7"),
        ("1.1.1.1, 203.0.113.7", "203.0.113.7"),  # o primeiro foi forjado pelo cliente
        ("", "127.0.0.1"),
    ],
)
def test_only_the_address_written_by_our_proxy_counts(forwarded, expected):
    request = RequestFactory().get("/", headers={"X-Forwarded-For": forwarded})
    assert client_ip_behind_proxy(request) == expected
