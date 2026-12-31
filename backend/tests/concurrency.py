from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

from django.db import connection


def at_the_same_time(calls):
    """Executa as chamadas juntas, cada uma com a própria conexão, e devolve as respostas."""
    barrier = Barrier(len(calls))

    def execute(call):
        try:
            barrier.wait()
            return call()
        finally:
            connection.close()

    with ThreadPoolExecutor(len(calls)) as pool:
        return list(pool.map(execute, calls))
