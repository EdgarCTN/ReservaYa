from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.dependencias import SesionBD, UsuarioActual
from app.esquemas import ReclamoDatos, ReclamoPublico
from app.modelos import Espacio, Reclamo, Reserva

router = APIRouter(prefix="/reclamos", tags=["reclamos"])


@router.post("", response_model=ReclamoPublico, status_code=status.HTTP_201_CREATED)
def crear(datos: ReclamoDatos, bd: SesionBD, usuario: UsuarioActual):
    if datos.reserva_id is not None:
        # Vale tanto para el cliente de la reserva como para el dueño del espacio
        reserva = bd.get(Reserva, datos.reserva_id)
        participa = reserva and (
            reserva.cliente_id == usuario.id
            or bd.get(Espacio, reserva.espacio_id).dueno_id == usuario.id
        )
        if not participa:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Reserva no encontrada")
    reclamo = Reclamo(usuario_id=usuario.id, **datos.model_dump())
    bd.add(reclamo)
    bd.commit()
    return reclamo


@router.get("", response_model=list[ReclamoPublico])
def mios(bd: SesionBD, usuario: UsuarioActual):
    consulta = select(Reclamo).where(Reclamo.usuario_id == usuario.id)
    return bd.scalars(consulta.order_by(Reclamo.id.desc())).all()
