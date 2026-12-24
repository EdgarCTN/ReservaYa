import logging

from app.config import obtener_ajustes

registro = logging.getLogger("uvicorn.error")


def enviar_recuperacion(correo: str, enlace: str) -> None:
    # El envío real llega en la fase 8. El enlace solo se muestra en desarrollo,
    # porque quien lea los registros podría usarlo
    if obtener_ajustes().entorno == "desarrollo":
        registro.info("Recuperación para %s: %s", correo, enlace)
    else:
        registro.warning("Envío de correos aún no disponible")
