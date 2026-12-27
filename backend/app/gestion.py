"""Lo que pasa con una reserva después de creada: cancelar, reprogramar y revisar."""

from datetime import UTC, date, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modelos import (
    ESTADOS_ACTIVOS,
    Calificacion,
    Comprobante,
    Espacio,
    EstadoReserva,
    Reserva,
    Usuario,
)
from app.reservas import (
    ReservaRechazada,
    confirmar_cambios,
    consulta_visibles,
    momento,
    precio_si_libre,
    validar_fecha,
    vencer_reservas,
)

# Reprogramar solo se permite cuando aún habría devolución completa. Si no, alguien
# podría mover la reserva lejos y luego cancelarla para recuperar todo
PLAZO_DEVOLUCION_TOTAL = timedelta(hours=48)
PLAZO_DEVOLUCION_PARCIAL = timedelta(hours=24)


def reembolso_cliente(reserva: Reserva, ahora: datetime) -> Decimal:
    if reserva.estado == EstadoReserva.PENDIENTE_PAGO:
        return Decimal("0.00")
    # Pagó pero el dueño aún no confirma: se devuelve todo
    if reserva.estado == EstadoReserva.EN_REVISION:
        return reserva.precio_total
    falta = reserva.inicio - ahora
    if falta >= PLAZO_DEVOLUCION_TOTAL:
        parte = Decimal(1)
    elif falta >= PLAZO_DEVOLUCION_PARCIAL:
        parte = Decimal("0.5")
    else:
        parte = Decimal(0)
    return (reserva.precio_total * parte).quantize(Decimal("0.01"), ROUND_HALF_UP)


def se_puede_cancelar(reserva: Reserva, ahora: datetime) -> bool:
    vencida = reserva.estado == EstadoReserva.PENDIENTE_PAGO and reserva.vence_en <= ahora
    return reserva.estado in ESTADOS_ACTIVOS and reserva.inicio > ahora and not vencida


def se_puede_reprogramar(reserva: Reserva, ahora: datetime) -> bool:
    return (
        reserva.estado == EstadoReserva.CONFIRMADA
        and reserva.reprogramaciones == 0
        and reserva.inicio - ahora >= PLAZO_DEVOLUCION_TOTAL
    )


def se_puede_calificar(reserva: Reserva, ahora: datetime) -> bool:
    # Solo quien usó el espacio: cuenta propia, confirmada y ya terminada
    return (
        reserva.cliente_id is not None
        and reserva.estado == EstadoReserva.CONFIRMADA
        and reserva.fin <= ahora
    )


def bloquear_reserva(bd: Session, reserva_id: int) -> Reserva:
    """Vuelve a leer la fila con candado para decidir sobre su estado actual."""
    consulta = select(Reserva).where(Reserva.id == reserva_id).with_for_update()
    return bd.scalar(consulta.execution_options(populate_existing=True))


def cancelar(bd: Session, reserva_id: int, por: str, ahora: datetime | None = None) -> Reserva:
    """El permiso se comprueba antes de llamar. `por` es "cliente" o "dueno"."""
    ahora = ahora or datetime.now(UTC)
    reserva = bloquear_reserva(bd, reserva_id)
    if not se_puede_cancelar(reserva, ahora):
        raise ReservaRechazada("Esta reserva ya no se puede cancelar")

    if por == "cliente":
        monto = reembolso_cliente(reserva, ahora)
    elif reserva.estado == EstadoReserva.PENDIENTE_PAGO:
        monto = Decimal("0.00")
    else:
        # Si cancela el dueño se devuelve todo. Lo presencial se arregla en persona
        monto = None if reserva.presencial else reserva.precio_total

    reserva.estado = EstadoReserva.CANCELADA
    reserva.cancelada_por, reserva.cancelada_en = por, ahora
    reserva.monto_reembolso, reserva.vence_en = monto, None
    bd.commit()
    return reserva


def reprogramar(
    bd: Session,
    reserva: Reserva,
    fecha: date,
    hora_inicio: int,
    hora_fin: int,
    ahora: datetime | None = None,
) -> Reserva:
    ahora = ahora or datetime.now(UTC)
    validar_fecha(fecha, ahora)
    # Mismo orden de candados que al crear: espacio y después la reserva
    espacio = bd.scalar(
        consulta_visibles().where(Espacio.id == reserva.espacio_id).with_for_update(of=Espacio)
    )
    if not espacio:
        raise ReservaRechazada("Este espacio no está disponible")
    vencer_reservas(bd, ahora, espacio.id)
    reserva = bloquear_reserva(bd, reserva.id)

    if not se_puede_reprogramar(reserva, ahora):
        raise ReservaRechazada("Solo se reprograma una vez, confirmada y con 48 horas o más")
    if timedelta(hours=hora_fin - hora_inicio) != reserva.fin - reserva.inicio:
        raise ReservaRechazada("El nuevo horario debe durar lo mismo")
    precio = precio_si_libre(bd, espacio, fecha, hora_inicio, hora_fin, ahora, reserva.id)
    if precio > reserva.precio_total:
        raise ReservaRechazada("Ese horario cuesta más. Cancela y reserva de nuevo")

    reserva.inicio, reserva.fin = momento(fecha, hora_inicio), momento(fecha, hora_fin)
    reserva.reprogramaciones += 1
    confirmar_cambios(bd)
    return reserva


def reservar_presencial(
    bd: Session,
    dueno: Usuario,
    espacio_id: int,
    nombre_contacto: str,
    fecha: date,
    hora_inicio: int,
    hora_fin: int,
    ahora: datetime | None = None,
) -> Reserva:
    ahora = ahora or datetime.now(UTC)
    validar_fecha(fecha, ahora)
    espacio = bd.scalar(
        consulta_visibles()
        .where(Espacio.id == espacio_id, Espacio.dueno_id == dueno.id)
        .with_for_update(of=Espacio)
    )
    if not espacio:
        raise ReservaRechazada("El espacio no es tuyo o aún no está publicado")
    vencer_reservas(bd, ahora, espacio_id)
    # Quien llega en persona puede tomar la hora que ya empezó
    desde = ahora - timedelta(hours=1)
    reserva = Reserva(
        espacio_id=espacio_id,
        nombre_contacto=nombre_contacto,
        presencial=True,
        inicio=momento(fecha, hora_inicio),
        fin=momento(fecha, hora_fin),
        estado=EstadoReserva.CONFIRMADA,
        precio_total=precio_si_libre(bd, espacio, fecha, hora_inicio, hora_fin, desde),
    )
    bd.add(reserva)
    confirmar_cambios(bd)
    return reserva


def vista(bd: Session, reserva: Reserva, ahora: datetime | None = None) -> dict:
    """Campos comunes que ven el cliente y el dueño."""
    ahora = ahora or datetime.now(UTC)
    espacio = bd.get(Espacio, reserva.espacio_id)
    comprobante = bd.scalar(select(Comprobante).where(Comprobante.reserva_id == reserva.id))
    campos = (
        "id",
        "espacio_id",
        "inicio",
        "fin",
        "estado",
        "precio_total",
        "vence_en",
        "presencial",
        "motivo_rechazo",
        "monto_reembolso",
    )
    por_pagar = reserva.estado == EstadoReserva.PENDIENTE_PAGO
    puntuacion = bd.scalar(
        select(Calificacion.puntuacion).where(Calificacion.reserva_id == reserva.id)
    )
    return {
        **{c: getattr(reserva, c) for c in campos},
        "espacio": espacio.nombre,
        "tiene_comprobante": comprobante is not None,
        "reembolso_si_cancela": reembolso_cliente(reserva, ahora)
        if se_puede_cancelar(reserva, ahora)
        else None,
        "puede_reprogramar": se_puede_reprogramar(reserva, ahora),
        "datos_pago": bd.get(Usuario, espacio.dueno_id).datos_pago if por_pagar else None,
        "puede_calificar": puntuacion is None and se_puede_calificar(reserva, ahora),
        "puntuacion": puntuacion,
    }
