from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select

from app.dependencias import SesionBD, requiere_rol
from app.esquemas import ReservaDatos, ReservaPublica
from app.modelos import Espacio, Reserva, Rol, Usuario
from app.reservas import ReservaRechazada, crear_reserva

router = APIRouter(prefix="/reservas", tags=["reservas"])
Cliente = Annotated[Usuario, Depends(requiere_rol(Rol.CLIENTE))]


def propias(cliente: Usuario):
    return (
        select(Reserva, Espacio.nombre)
        .join(Espacio, Espacio.id == Reserva.espacio_id)
        .where(Reserva.cliente_id == cliente.id)
    )


def publica(reserva: Reserva, nombre: str) -> ReservaPublica:
    campos = ("id", "espacio_id", "inicio", "fin", "estado", "precio_total", "vence_en")
    return ReservaPublica(espacio=nombre, **{c: getattr(reserva, c) for c in campos})


@router.post("", response_model=ReservaPublica, status_code=status.HTTP_201_CREATED)
def reservar(datos: ReservaDatos, bd: SesionBD, cliente: Cliente):
    try:
        reserva = crear_reserva(bd, cliente.id, **datos.model_dump())
    except ReservaRechazada as error:
        bd.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, str(error)) from None
    return publica(reserva, bd.get(Espacio, reserva.espacio_id).nombre)


@router.get("", response_model=list[ReservaPublica])
def historial(bd: SesionBD, cliente: Cliente):
    consulta = propias(cliente).order_by(Reserva.inicio.desc())
    return [publica(*fila) for fila in bd.execute(consulta)]


@router.get("/{reserva_id}", response_model=ReservaPublica)
def ver(reserva_id: int, bd: SesionBD, cliente: Cliente):
    fila = bd.execute(propias(cliente).where(Reserva.id == reserva_id)).first()
    if not fila:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Reserva no encontrada")
    return publica(*fila)
