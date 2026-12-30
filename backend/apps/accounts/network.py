def client_ip_behind_proxy(request) -> str:
    """IP de quem acessa, quando o Django está atrás do Caddy.

    Vale só o último endereço de X-Forwarded-For, que é o escrito pelo nosso proxy.
    Os anteriores podem ter sido inventados pelo cliente.
    """
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
    return forwarded.rsplit(",", 1)[-1].strip() or request.META["REMOTE_ADDR"]
