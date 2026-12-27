"""Vencimiento periódico. Lo usa Celery y, sin Redis, la propia API."""

import asyncio
import logging

from sqlalchemy.orm import Session

from app.db import motor_app
from app.reservas import vencer_reservas

registro = logging.getLogger("uvicorn.error")
SEGUNDOS = 60


def vencer_una_vez() -> None:
    with Session(motor_app()) as bd:
        vencer_reservas(bd)
        bd.commit()


async def vencer_periodicamente() -> None:
    while True:
        try:
            # En otro hilo para no frenar las peticiones mientras consulta la base
            await asyncio.to_thread(vencer_una_vez)
        except Exception:
            # Si la base falla un momento, se vuelve a intentar en la siguiente vuelta
            registro.exception("No se pudo vencer las reservas")
        await asyncio.sleep(SEGUNDOS)
