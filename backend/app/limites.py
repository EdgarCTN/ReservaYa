"""Límite de intentos. Cuenta en Redis o, sin él, en la memoria del único proceso."""

import logging
import threading
import time
from functools import lru_cache

import redis
from fastapi import HTTPException, Request, status

from app.config import obtener_ajustes
from app.seguridad import resumir_token

registro = logging.getLogger("uvicorn.error")
VENTANA_LOGIN = 15 * 60
VENTANA_RECUPERAR = 60 * 60
VENTANA_REGISTRO = 60 * 60
_memoria: dict[str, tuple[int, float]] = {}
_candado = threading.Lock()


@lru_cache
def cliente_redis(url: str) -> redis.Redis:
    return redis.Redis.from_url(url, socket_connect_timeout=1, socket_timeout=1)


def sumar(clave: str, ventana: int, cuanto: int = 1) -> int:
    """Devuelve cuántos intentos van. La ventana empieza con el primero."""
    if url := obtener_ajustes().redis_url:
        try:
            with cliente_redis(url).pipeline() as tubo:
                tubo.set(clave, 0, ex=ventana, nx=True)
                tubo.incrby(clave, cuanto)
                return tubo.execute()[1]
        except redis.RedisError:
            registro.exception("Redis no responde, se cuenta en memoria")
    ahora = time.monotonic()
    with _candado:
        # Se quitan las vencidas para que la memoria no crezca sin fin
        for vieja in [c for c, (_, fin) in _memoria.items() if fin <= ahora]:
            del _memoria[vieja]
        total, fin = _memoria.get(clave, (0, ahora + ventana))
        _memoria[clave] = (total + cuanto, fin)
        return total + cuanto


def vaciar() -> None:
    _memoria.clear()


def ip_de(peticion: Request) -> str:
    # El cliente puede inventar X-Forwarded-For. Solo vale lo que añadieron
    # nuestros proxies, que está al final de la lista
    proxies = obtener_ajustes().proxies_de_confianza
    # Puede llegar repartida en varias cabeceras: se leen todas, en orden
    recibido = ",".join(peticion.headers.getlist("x-forwarded-for"))
    cadena = [p.strip() for p in recibido.split(",") if p.strip()]
    if proxies and len(cadena) >= proxies:
        return cadena[-proxies]
    return peticion.client.host if peticion.client else "desconocida"


def demasiados(ventana: int) -> HTTPException:
    return HTTPException(
        status.HTTP_429_TOO_MANY_REQUESTS,
        f"Demasiados intentos. Espera {ventana // 60} minutos",
        headers={"Retry-After": str(ventana)},
    )


def contar_login(peticion: Request, correo: str):
    """Cuenta el intento antes de revisar la clave. Devuelve cómo descontarlo si acierta."""
    ip, quien = ip_de(peticion), resumir_token(correo)
    # El tope por correo frena a quien cambia de IP
    topes = {f"login:{ip}:{quien}": 5, f"login-ip:{ip}": 20, f"login-correo:{quien}": 30}
    pasados = [sumar(c, VENTANA_LOGIN) > tope for c, tope in topes.items()]
    if any(pasados):
        raise demasiados(VENTANA_LOGIN)

    def acerto() -> None:
        for clave in topes:
            sumar(clave, VENTANA_LOGIN, -1)

    return acerto


def contar_registro(peticion: Request) -> None:
    """Frena la creación de cuentas en masa, que además permitiría acaparar horarios."""
    if sumar(f"registro-ip:{ip_de(peticion)}", VENTANA_REGISTRO) > 20:
        raise demasiados(VENTANA_REGISTRO)


def permitir_recuperacion(peticion: Request, correo: str) -> bool:
    if sumar(f"recuperar-ip:{ip_de(peticion)}", VENTANA_RECUPERAR) > 10:
        raise demasiados(VENTANA_RECUPERAR)
    # Por correo no se avisa: la respuesta es la misma, solo que no se envía
    return sumar(f"recuperar:{resumir_token(correo)}", VENTANA_RECUPERAR) <= 3
