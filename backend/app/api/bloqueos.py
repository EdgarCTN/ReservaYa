from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import or_, select

from app.dependencias import SesionBD
from app.esquemas import BloqueoDatos, BloqueoPublico
from app.modelos import ESTADOS_ACTIVOS, Bloqueo, EstadoReserva, Reserva
from app.permisos import Dueno, espacio_propio

router = APIRouter(prefix="/espacios/{espacio_id}/bloqueos", tags=["bloqueos"])


@router.get("", response_model=list[BloqueoPublico])
def listar(espacio_id: int, bd: SesionBD, dueno: Dueno):
    espacio_propio(bd, espacio_id, dueno)
    consulta = select(Bloqueo).where(Bloqueo.espacio_id == espacio_id).order_by(Bloqueo.inicio)
    return bd.scalars(consulta).all()


@router.post("", response_model=BloqueoPublico, status_code=status.HTTP_201_CREATED)
def crear(espacio_id: int, datos: BloqueoDatos, bd: SesionBD, dueno: Dueno):
    # El mismo bloqueo de fila deberá usar la fase 5 al reservar
    espacio_propio(bd, espacio_id, dueno, bloquear=True)
    ocupado = bd.scalar(
        select(Reserva.id)
        .where(
            Reserva.espacio_id == espacio_id,
            Reserva.estado.in_(ESTADOS_ACTIVOS),
            Reserva.inicio < datos.fin,
            Reserva.fin > datos.inicio,
            # Una reserva sin pagar que ya venció no cuenta
            or_(
                Reserva.estado != EstadoReserva.PENDIENTE_PAGO,
                Reserva.vence_en > datetime.now(UTC),
            ),
        )
        .limit(1)
    )
    if ocupado:
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya hay una reserva en ese horario")
    bloqueo = Bloqueo(espacio_id=espacio_id, **datos.model_dump())
    bd.add(bloqueo)
    bd.commit()
    return bloqueo


@router.delete("/{bloqueo_id}", status_code=status.HTTP_204_NO_CONTENT)
def quitar(espacio_id: int, bloqueo_id: int, bd: SesionBD, dueno: Dueno):
    espacio_propio(bd, espacio_id, dueno)
    bloqueo = bd.get(Bloqueo, bloqueo_id)
    if not bloqueo or bloqueo.espacio_id != espacio_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Bloqueo no encontrado")
    bd.delete(bloqueo)
    bd.commit()
