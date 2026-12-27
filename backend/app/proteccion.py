"""Quién puede llamar, cuánto puede enviar y qué cabeceras lleva la respuesta."""

import hmac

from starlette.datastructures import MutableHeaders
from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse

from app.config import obtener_ajustes

# Un poco más que la foto más grande (5 MB), por los demás campos del formulario
MAX_PETICION = 6 * 1024 * 1024
DEMASIADO = "La petición es demasiado grande"


class Proteccion:
    """Middleware ASGI. Sin él se recibiría un archivo entero antes de rechazarlo."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        async def enviar(mensaje):
            if mensaje["type"] == "http.response.start":
                cabeceras = MutableHeaders(scope=mensaje)
                cabeceras["X-Content-Type-Options"] = "nosniff"
                cabeceras["X-Frame-Options"] = "DENY"
                cabeceras["Referrer-Policy"] = "no-referrer"
                # Las fotos son públicas y se pueden guardar en caché; lo demás no
                if not scope["path"].startswith("/api/archivos/"):
                    cabeceras.setdefault("Cache-Control", "no-store")
            await send(mensaje)

        cabeceras_recibidas = dict(scope["headers"])
        secreto = obtener_ajustes().secreto_origen
        # La ruta de salud queda libre: la consultan Render y el programador externo
        if secreto and scope["path"] != "/api/salud":
            recibido = cabeceras_recibidas.get(b"x-origin-secret", b"")
            if not hmac.compare_digest(recibido, secreto.encode()):
                respuesta = JSONResponse({"detail": "Acceso no permitido"}, status_code=403)
                return await respuesta(scope, receive, enviar)

        declarado = cabeceras_recibidas.get(b"content-length", b"")
        if declarado.isdigit() and int(declarado) > MAX_PETICION:
            respuesta = JSONResponse({"detail": DEMASIADO}, status_code=413)
            return await respuesta(scope, receive, enviar)

        recibidos = 0

        async def recibir():
            # El tamaño declarado puede faltar, así que también se cuenta lo que llega
            nonlocal recibidos
            mensaje = await receive()
            recibidos += len(mensaje.get("body", b""))
            if recibidos > MAX_PETICION:
                raise HTTPException(413, DEMASIADO)
            return mensaje

        await self.app(scope, recibir, enviar)
