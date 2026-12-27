from contextlib import contextmanager
from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    Form,
    HTTPException,
    Response,
    UploadFile,
    status,
)
from sqlalchemy import select, update

from app import almacen
from app.avisos import avisar
from app.dependencias import SesionBD, UsuarioActual, requiere_rol
from app.esquemas import HorarioNuevo, ReservaDatos, ReservaPublica
from app.gestion import cancelar, reprogramar, vista
from app.modelos import Comprobante, Espacio, EstadoReserva, Reserva, Rol, Usuario
from app.reservas import ReservaRechazada, crear_reserva, vencer_reservas

router = APIRouter(prefix="/reservas", tags=["reservas"])
Cliente = Annotated[Usuario, Depends(requiere_rol(Rol.CLIENTE))]


def no_encontrada() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "Reserva no encontrada")


@contextmanager
def reglas(bd):
    """Convierte una regla incumplida en un 409 y suelta los candados."""
    try:
        yield
    except ReservaRechazada as error:
        bd.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, str(error)) from None


def propia(bd: SesionBD, reserva_id: int, cliente: Usuario) -> Reserva:
    reserva = bd.get(Reserva, reserva_id)
    if not reserva or reserva.cliente_id != cliente.id:
        raise no_encontrada()
    return reserva


@router.post("", response_model=ReservaPublica, status_code=status.HTTP_201_CREATED)
def reservar(datos: ReservaDatos, bd: SesionBD, cliente: Cliente, fondo: BackgroundTasks):
    with reglas(bd):
        reserva = crear_reserva(bd, cliente.id, **datos.model_dump())
    avisar(bd, fondo, reserva.id, "creada")
    return vista(bd, reserva)


@router.get("", response_model=list[ReservaPublica])
def historial(bd: SesionBD, cliente: Cliente):
    # En producción la tarea periódica corre cada hora: aquí se pone al día antes de mostrar
    vencer_reservas(bd)
    bd.commit()
    consulta = select(Reserva).where(Reserva.cliente_id == cliente.id)
    return [vista(bd, r) for r in bd.scalars(consulta.order_by(Reserva.inicio.desc()))]


@router.get("/{reserva_id}", response_model=ReservaPublica)
def ver(reserva_id: int, bd: SesionBD, cliente: Cliente):
    return vista(bd, propia(bd, reserva_id, cliente))


@router.post("/{reserva_id}/cancelar", response_model=ReservaPublica)
def anular(reserva_id: int, bd: SesionBD, cliente: Cliente, fondo: BackgroundTasks):
    estado = propia(bd, reserva_id, cliente).estado
    with reglas(bd):
        reserva = cancelar(bd, reserva_id, "cliente")
    # Al dueño no le interesa una reserva que nunca se pagó
    if estado != EstadoReserva.PENDIENTE_PAGO:
        avisar(bd, fondo, reserva_id, "cancelada_por_cliente")
    return vista(bd, reserva)


@router.post("/{reserva_id}/reprogramar", response_model=ReservaPublica)
def mover(reserva_id: int, datos: HorarioNuevo, bd: SesionBD, cliente: Cliente):
    reserva = propia(bd, reserva_id, cliente)
    with reglas(bd):
        return vista(bd, reprogramar(bd, reserva, **datos.model_dump()))


@router.post("/{reserva_id}/comprobante", response_model=ReservaPublica)
def subir_comprobante(
    reserva_id: int,
    archivo: UploadFile,
    metodo: Annotated[Literal["yape", "transferencia"], Form()],
    numero_operacion: Annotated[str, Form(min_length=4, max_length=30, pattern=r"^[A-Za-z0-9-]+$")],
    bd: SesionBD,
    cliente: Cliente,
    fondo: BackgroundTasks,
):
    propia(bd, reserva_id, cliente)
    contenido = almacen.preparar_imagen(archivo.file.read(almacen.MAX_BYTES + 1))
    # Comprobar el plazo y cambiar de estado en una sola sentencia: así no puede
    # vencer entre una cosa y la otra, ni recibir dos comprobantes
    cambiada = bd.scalar(
        update(Reserva)
        .where(
            Reserva.id == reserva_id,
            Reserva.estado == EstadoReserva.PENDIENTE_PAGO,
            Reserva.vence_en > datetime.now(UTC),
        )
        .values(estado=EstadoReserva.EN_REVISION, vence_en=None)
        .returning(Reserva.id)
    )
    if cambiada is None:
        bd.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "La reserva ya no espera un comprobante")

    clave = almacen.guardar_privado(contenido)
    bd.add(
        Comprobante(
            reserva_id=reserva_id,
            metodo=metodo,
            numero_operacion=numero_operacion,
            archivo=clave,
        )
    )
    try:
        bd.commit()
    except Exception:
        almacen.borrar_privado(clave)
        raise
    avisar(bd, fondo, reserva_id, "comprobante")
    return vista(bd, bd.get(Reserva, reserva_id))


@router.get("/{reserva_id}/comprobante")
def ver_comprobante(reserva_id: int, bd: SesionBD, usuario: UsuarioActual):
    reserva = bd.get(Reserva, reserva_id)
    puede = reserva and (
        usuario.rol == Rol.ADMIN
        or reserva.cliente_id == usuario.id
        or bd.get(Espacio, reserva.espacio_id).dueno_id == usuario.id
    )
    comprobante = puede and bd.scalar(
        select(Comprobante).where(Comprobante.reserva_id == reserva_id)
    )
    if not comprobante:
        raise no_encontrada()
    return Response(
        almacen.leer_privado(comprobante.archivo),
        media_type="image/webp",
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )
