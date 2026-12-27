from datetime import date

from fastapi import APIRouter, BackgroundTasks, HTTPException, status
from sqlalchemy import select

from app.api.reservas import no_encontrada, reglas
from app.avisos import avisar
from app.dependencias import SesionBD
from app.esquemas import (
    DatosPago,
    EventoCalendario,
    Presencial,
    Rechazo,
    Reporte,
    ReservaDueno,
)
from app.gestion import bloquear_reserva, cancelar, reservar_presencial, vista
from app.modelos import Comprobante, Espacio, EstadoReserva, Reserva, Usuario
from app.permisos import Dueno
from app.reportes import calendario, reporte
from app.reservas import ReservaRechazada, vencer_reservas

router = APIRouter(prefix="/dueno", tags=["dueño"])


def para_dueno(bd: SesionBD, reserva: Reserva) -> dict:
    cliente = bd.get(Usuario, reserva.cliente_id) if reserva.cliente_id else None
    comprobante = bd.scalar(select(Comprobante).where(Comprobante.reserva_id == reserva.id))
    return vista(bd, reserva) | {
        "cliente": cliente.nombre if cliente else reserva.nombre_contacto,
        "metodo": comprobante and comprobante.metodo,
        "numero_operacion": comprobante and comprobante.numero_operacion,
    }


def mias(dueno: Usuario):
    return (
        select(Reserva)
        .join(Espacio, Espacio.id == Reserva.espacio_id)
        .where(Espacio.dueno_id == dueno.id)
    )


def comprobar_propia(bd: SesionBD, reserva_id: int, dueno: Usuario) -> None:
    if not bd.scalar(mias(dueno).where(Reserva.id == reserva_id)):
        raise no_encontrada()


@router.get("/datos-pago", response_model=DatosPago)
def ver_datos_pago(dueno: Dueno):
    return DatosPago(datos_pago=dueno.datos_pago)


@router.put("/datos-pago", response_model=DatosPago)
def guardar_datos_pago(datos: DatosPago, bd: SesionBD, dueno: Dueno):
    dueno.datos_pago = datos.datos_pago
    bd.commit()
    return datos


@router.get("/reservas", response_model=list[ReservaDueno])
def listar(bd: SesionBD, dueno: Dueno, estado: EstadoReserva | None = None):
    vencer_reservas(bd)
    bd.commit()
    consulta = mias(dueno).order_by(Reserva.inicio.desc()).limit(200)
    if estado:
        consulta = consulta.where(Reserva.estado == estado)
    return [para_dueno(bd, r) for r in bd.scalars(consulta)]


@router.post("/reservas", response_model=ReservaDueno, status_code=status.HTTP_201_CREATED)
def presencial(datos: Presencial, bd: SesionBD, dueno: Dueno):
    with reglas(bd):
        return para_dueno(bd, reservar_presencial(bd, dueno, **datos.model_dump()))


def revisar(
    bd: SesionBD,
    fondo: BackgroundTasks,
    reserva_id: int,
    estado: EstadoReserva,
    motivo: str | None = None,
):
    with reglas(bd):
        reserva = bloquear_reserva(bd, reserva_id)
        # Con el candado, aprobar y rechazar a la vez no pueden ganar los dos
        if reserva.estado != EstadoReserva.EN_REVISION:
            raise ReservaRechazada("La reserva no está esperando revisión")
        reserva.estado, reserva.motivo_rechazo = estado, motivo
        bd.commit()
    # El nombre del estado coincide con el del aviso
    avisar(bd, fondo, reserva_id, estado.value)
    return para_dueno(bd, reserva)


@router.post("/reservas/{reserva_id}/aprobar", response_model=ReservaDueno)
def aprobar(reserva_id: int, bd: SesionBD, dueno: Dueno, fondo: BackgroundTasks):
    comprobar_propia(bd, reserva_id, dueno)
    return revisar(bd, fondo, reserva_id, EstadoReserva.CONFIRMADA)


@router.post("/reservas/{reserva_id}/rechazar", response_model=ReservaDueno)
def rechazar(
    reserva_id: int, datos: Rechazo, bd: SesionBD, dueno: Dueno, fondo: BackgroundTasks
):
    comprobar_propia(bd, reserva_id, dueno)
    return revisar(bd, fondo, reserva_id, EstadoReserva.RECHAZADA, datos.motivo)


@router.post("/reservas/{reserva_id}/cancelar", response_model=ReservaDueno)
def anular(reserva_id: int, bd: SesionBD, dueno: Dueno, fondo: BackgroundTasks):
    comprobar_propia(bd, reserva_id, dueno)
    with reglas(bd):
        reserva = cancelar(bd, reserva_id, "dueno")
    avisar(bd, fondo, reserva_id, "cancelada_por_dueno")
    return para_dueno(bd, reserva)


def validar_rango(desde: date, hasta: date, maximo: int) -> None:
    if not 0 <= (hasta - desde).days < maximo:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, f"El rango debe ser de 1 a {maximo} días"
        )


@router.get("/calendario", response_model=list[EventoCalendario])
def ver_calendario(
    desde: date, hasta: date, bd: SesionBD, dueno: Dueno, espacio_id: int | None = None
):
    validar_rango(desde, hasta, 42)
    return calendario(bd, dueno.id, desde, hasta, espacio_id)


@router.get("/reportes", response_model=Reporte)
def ver_reporte(
    desde: date, hasta: date, bd: SesionBD, dueno: Dueno, espacio_id: int | None = None
):
    validar_rango(desde, hasta, 366)
    return reporte(bd, dueno.id, desde, hasta, espacio_id)
