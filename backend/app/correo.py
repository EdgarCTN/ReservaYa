"""Envío de correos por la API de Brevo. Render gratis bloquea SMTP."""

import logging

import httpx2

from app.config import obtener_ajustes

registro = logging.getLogger("uvicorn.error")
URL_BREVO = "https://api.brevo.com/v3/smtp/email"


class ErrorTemporal(Exception):
    """Fallo que vale la pena reintentar."""


def enviar(destino: str, asunto: str, texto: str) -> None:
    ajustes = obtener_ajustes()
    configurado = ajustes.brevo_api_key and ajustes.correo_remitente
    # Las cuentas de ejemplo (.test) no existen y los rebotes dañan la reputación
    if not configurado or destino.endswith(".test"):
        # El texto puede llevar un enlace secreto: solo se muestra en desarrollo
        if ajustes.entorno == "desarrollo":
            registro.info("Correo para %s: %s\n%s", destino, asunto, texto)
        else:
            registro.warning("No se envió el correo: %s", asunto)
        return

    try:
        respuesta = httpx2.post(
            URL_BREVO,
            headers={"api-key": ajustes.brevo_api_key},
            json={
                "sender": {"name": ajustes.nombre_app, "email": ajustes.correo_remitente},
                "to": [{"email": destino}],
                "subject": asunto,
                "textContent": texto,
            },
            timeout=10,
        )
    except httpx2.TransportError as error:
        raise ErrorTemporal("No hubo respuesta de Brevo") from error
    if respuesta.status_code == 429 or respuesta.status_code >= 500:
        raise ErrorTemporal(f"Brevo respondió {respuesta.status_code}")
    if respuesta.status_code >= 400:
        # Clave o remitente mal puestos: reintentar no lo arregla
        registro.error("Brevo rechazó el correo (%s): %s", respuesta.status_code, respuesta.text)


def despachar(destino: str, asunto: str, texto: str) -> None:
    """Lo manda a la cola si hay Redis; si no, lo envía aquí. Nunca lanza errores."""
    if obtener_ajustes().redis_url:
        # Se importa aquí porque trabajos también usa este módulo
        from app.trabajos import tarea_correo

        try:
            tarea_correo.apply_async((destino, asunto, texto), retry=False)
            return
        except Exception:
            registro.exception("La cola no responde, se envía directo")
    try:
        enviar(destino, asunto, texto)
    except Exception:
        registro.exception("No se pudo enviar el correo: %s", asunto)


def enviar_recuperacion(destino: str, enlace: str) -> None:
    minutos = obtener_ajustes().minutos_recuperacion
    despachar(
        destino,
        "Recupera tu clave de ReservaYa",
        f"Abre este enlace para elegir una clave nueva. Vence en {minutos} minutos.\n\n"
        f"{enlace}\n\nSi no lo pediste, ignora este correo.",
    )
