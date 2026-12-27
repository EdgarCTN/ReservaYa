"""Tareas periódicas. Las lanza Celery beat y, sin Redis, la propia API."""

import asyncio
import logging

from sqlalchemy.orm import Session

from app.config import obtener_ajustes
from app.db import motor_app
from app.recordatorios import enviar_recordatorios, limpiar_tokens
from app.reservas import vencer_reservas

registro = logging.getLogger("uvicorn.error")
SEGUNDOS = 60


def vencer_una_vez() -> None:
    with Session(motor_app()) as bd:
        vencer_reservas(bd)
        bd.commit()


def recordar_una_vez() -> None:
    with Session(motor_app()) as bd:
        enviar_recordatorios(bd)


def limpiar_una_vez() -> None:
    with Session(motor_app()) as bd:
        limpiar_tokens(bd)


async def ejecutar_periodicamente() -> None:
    # La primera vuelta es inmediata: en Render gratis basta una visita que despierte la API
    while True:
        for tarea in (vencer_una_vez, recordar_una_vez, limpiar_una_vez):
            try:
                # En otro hilo para no frenar las peticiones mientras consulta la base
                await asyncio.to_thread(tarea)
            except Exception:
                # Si algo falla, las demás siguen y se reintenta en la próxima vuelta
                registro.exception("Falló la tarea %s", tarea.__name__)
        await asyncio.sleep(obtener_ajustes().minutos_entre_tareas * 60)
