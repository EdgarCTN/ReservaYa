"""Cola de Celery. El worker ejecuta las tareas y beat lanza las periódicas."""

from celery import Celery

from app import correo
from app.config import obtener_ajustes
from app.tareas import SEGUNDOS, limpiar_una_vez, recordar_una_vez, vencer_una_vez

celery = Celery("reservaya", broker=obtener_ajustes().redis_url or "memory://")
celery.conf.update(
    task_ignore_result=True,
    timezone="UTC",
    broker_connection_retry_on_startup=True,
    # Si Redis no contesta, la petición web no debe quedarse esperando
    broker_transport_options={"socket_connect_timeout": 2, "socket_timeout": 5},
    beat_schedule={
        "vencer-reservas": {"task": "reservas.vencer", "schedule": SEGUNDOS},
        "recordatorios": {"task": "reservas.recordar", "schedule": 300},
        "limpiar-tokens": {"task": "tokens.limpiar", "schedule": 3600},
    },
)


@celery.task(
    name="correo.enviar",
    autoretry_for=(correo.ErrorTemporal,),
    retry_backoff=30,
    max_retries=4,
)
def tarea_correo(destino: str, asunto: str, texto: str) -> None:
    correo.enviar(destino, asunto, texto)


@celery.task(name="reservas.vencer")
def tarea_vencer() -> None:
    vencer_una_vez()


@celery.task(name="reservas.recordar")
def tarea_recordar() -> None:
    recordar_una_vez()


@celery.task(name="tokens.limpiar")
def tarea_limpiar() -> None:
    limpiar_una_vez()
