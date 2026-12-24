import hashlib
import secrets
from datetime import UTC, datetime, timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from app.config import obtener_ajustes

_hasher = PasswordHasher()
# Se verifica contra este cuando el correo no existe, para que ambos casos tarden parecido
HASH_FALSO = _hasher.hash(secrets.token_urlsafe(16))
ALGORITMO = "HS256"


def crear_hash(clave: str) -> str:
    return _hasher.hash(clave)


def verificar_clave(clave: str, clave_hash: str) -> bool:
    try:
        return _hasher.verify(clave_hash, clave)
    except (VerificationError, InvalidHashError):
        return False


def crear_token_sesion(usuario_id: int, version: int) -> str:
    ajustes = obtener_ajustes()
    datos = {
        "sub": str(usuario_id),
        "ver": version,
        "exp": datetime.now(UTC) + timedelta(minutes=ajustes.minutos_sesion),
    }
    # El rol no va en el token: se lee de la base en cada petición
    return jwt.encode(datos, ajustes.jwt_secreto, algorithm=ALGORITMO)


def leer_token_sesion(token: str) -> tuple[int, int] | None:
    try:
        datos = jwt.decode(
            token,
            obtener_ajustes().jwt_secreto,
            algorithms=[ALGORITMO],
            options={"require": ["sub", "ver", "exp"]},
        )
        return int(datos["sub"]), int(datos["ver"])
    except (jwt.InvalidTokenError, ValueError):
        return None


def resumir_token(token: str) -> str:
    # Basta SHA-256 porque el token es aleatorio y largo, no una clave elegida por alguien
    return hashlib.sha256(token.encode()).hexdigest()
