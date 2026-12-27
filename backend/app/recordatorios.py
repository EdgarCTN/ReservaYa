"""Recordatorios y limpieza periódica."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, exists, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app import correo
from app.avisos import mensaje
from app.modelos import Comprobante, EstadoReserva, Recordatorio, Reserva, TokenRecuperacion

ANTICIPACION = timedelta(hours=24)
ESPERA_REVISION = timedelta(hours=2)


def pendientes(bd: Session, tipo: str, *condiciones) -> list[Reserva]:
    ya_enviado = exists().where(
        Recordatorio.reserva_id == Reserva.id,
        Recordatorio.tipo == tipo,
        Recordatorio.inicio == Reserva.inicio,
    )
    return list(bd.scalars(select(Reserva).where(*condiciones, ~ya_enviado).limit(100)))


def enviar_recordatorios(bd: Session, ahora: datetime | None = None) -> int:
    ahora = ahora or datetime.now(UTC)
    proximas = pendientes(
        bd,
        "recordatorio",
        Reserva.estado == EstadoReserva.CONFIRMADA,
        Reserva.cliente_id.is_not(None),
        Reserva.inicio > ahora,
        Reserva.inicio <= ahora + ANTICIPACION,
    )
    sin_revisar = pendientes(
        bd,
        "revision_pendiente",
        Reserva.estado == EstadoReserva.EN_REVISION,
        Reserva.inicio > ahora,
        exists().where(
            Comprobante.reserva_id == Reserva.id,
            Comprobante.creado_en <= ahora - ESPERA_REVISION,
        ),
    )
    mensajes = []
    for tipo, reservas in (("recordatorio", proximas), ("revision_pendiente", sin_revisar)):
        for reserva in reservas:
            # Si dos procesos coinciden, solo uno logra insertar y enviar
            apartado = bd.scalar(
                insert(Recordatorio)
                .values(reserva_id=reserva.id, tipo=tipo, inicio=reserva.inicio)
                .on_conflict_do_nothing()
                .returning(Recordatorio.id)
            )
            if apartado:
                mensajes.append(mensaje(bd, reserva, tipo))
    # Primero se guarda: es preferible perder un recordatorio que repetirlo cada minuto
    bd.commit()
    for datos in mensajes:
        correo.despachar(*datos)
    return len(mensajes)


def limpiar_tokens(bd: Session, ahora: datetime | None = None) -> int:
    borrados = bd.execute(
        delete(TokenRecuperacion).where(
            or_(
                TokenRecuperacion.expira_en <= (ahora or datetime.now(UTC)),
                TokenRecuperacion.usado_en.is_not(None),
            )
        )
    ).rowcount
    bd.commit()
    return borrados
