"""Reglas de disponibilidad y reserva. Es el único lugar que decide si una hora está libre."""

from collections import defaultdict
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from sqlalchemy import or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.modelos import (
    ESTADOS_ACTIVOS,
    Bloqueo,
    Espacio,
    EstadoEspacio,
    EstadoReserva,
    FranjaPrecio,
    Horario,
    Reserva,
    Usuario,
)

LIMA = ZoneInfo("America/Lima")
MINUTOS_PARA_PAGAR = 15
DIAS_DE_ANTICIPACION = 90
# Evita que una sola cuenta acapare horarios sin pagar
MAX_SIN_PAGAR = 3


class ReservaRechazada(Exception):
    """La API la convierte en un 409 con este mensaje."""


def momento(fecha: date, hora: int) -> datetime:
    """Hora de Lima a un instante con zona. La hora 24 es el inicio del día siguiente."""
    inicio_del_dia = datetime.combine(fecha, time(), LIMA)
    return (inicio_del_dia + timedelta(hours=hora)).astimezone(UTC)


def consulta_visibles():
    """Espacios que el público puede ver y reservar."""
    return (
        select(Espacio)
        .join(Usuario, Usuario.id == Espacio.dueno_id)
        .where(
            Espacio.estado == EstadoEspacio.APROBADO,
            Usuario.activo,
            Usuario.dueno_aprobado,
        )
    )


def horas_libres(
    bd: Session,
    espacios: list[Espacio],
    fecha: date,
    ahora: datetime | None = None,
    sin_contar: int | None = None,
) -> dict[int, dict[int, Decimal]]:
    """Para cada espacio, las horas libres de ese día y su precio.

    Carga todo en cuatro consultas, sin importar cuántos espacios sean.
    """
    ahora = ahora or datetime.now(UTC)
    ids = [e.id for e in espacios]
    dia = fecha.weekday()

    def del_dia(modelo):
        return bd.scalars(
            select(modelo).where(modelo.espacio_id.in_(ids), modelo.dia_semana == dia)
        )

    abiertas, especiales, ocupadas = defaultdict(set), {}, defaultdict(list)
    for h in del_dia(Horario):
        abiertas[h.espacio_id].update(range(h.hora_inicio, h.hora_fin))
    for f in del_dia(FranjaPrecio):
        for hora in range(f.hora_inicio, f.hora_fin):
            especiales[f.espacio_id, hora] = f.precio_hora

    desde, hasta = momento(fecha, 0), momento(fecha, 24)
    reservas = select(Reserva).where(
        Reserva.espacio_id.in_(ids),
        Reserva.estado.in_(ESTADOS_ACTIVOS),
        Reserva.inicio < hasta,
        Reserva.fin > desde,
        # Una sin pagar y vencida ya no ocupa, aunque la tarea aún no la haya marcado
        or_(Reserva.estado != EstadoReserva.PENDIENTE_PAGO, Reserva.vence_en > ahora),
    )
    bloqueos = select(Bloqueo).where(
        Bloqueo.espacio_id.in_(ids), Bloqueo.inicio < hasta, Bloqueo.fin > desde
    )
    if sin_contar is not None:
        # Al reprogramar, la reserva no debe chocar consigo misma
        reservas = reservas.where(Reserva.id != sin_contar)
    for consulta in (reservas, bloqueos):
        for ocupado in bd.scalars(consulta):
            ocupadas[ocupado.espacio_id].append((ocupado.inicio, ocupado.fin))

    def libre(espacio_id: int, hora: int) -> bool:
        inicio, fin = momento(fecha, hora), momento(fecha, hora + 1)
        return inicio > ahora and not any(a < fin and b > inicio for a, b in ocupadas[espacio_id])

    return {
        e.id: {
            hora: especiales.get((e.id, hora), e.precio_hora)
            for hora in sorted(abiertas[e.id])
            if libre(e.id, hora)
        }
        for e in espacios
    }


def vencer_reservas(bd: Session, ahora: datetime | None = None, espacio_id: int | None = None):
    """Marca como vencidas las reservas sin pagar. No hace commit."""
    consulta = update(Reserva).where(
        Reserva.estado == EstadoReserva.PENDIENTE_PAGO,
        Reserva.vence_en <= (ahora or datetime.now(UTC)),
    )
    if espacio_id is not None:
        consulta = consulta.where(Reserva.espacio_id == espacio_id)
    return bd.execute(consulta.values(estado=EstadoReserva.VENCIDA)).rowcount


def validar_fecha(fecha: date, ahora: datetime) -> None:
    hoy = ahora.astimezone(LIMA).date()
    if not hoy <= fecha <= hoy + timedelta(days=DIAS_DE_ANTICIPACION):
        raise ReservaRechazada(f"Solo se reserva desde hoy hasta {DIAS_DE_ANTICIPACION} días")


def precio_si_libre(
    bd: Session,
    espacio: Espacio,
    fecha: date,
    hora_inicio: int,
    hora_fin: int,
    ahora: datetime,
    sin_contar: int | None = None,
) -> Decimal:
    libres = horas_libres(bd, [espacio], fecha, ahora, sin_contar)[espacio.id]
    pedidas = range(hora_inicio, hora_fin)
    if not all(hora in libres for hora in pedidas):
        raise ReservaRechazada("Ese horario ya no está disponible")
    return sum(libres[hora] for hora in pedidas)


def crear_reserva(
    bd: Session,
    cliente_id: int,
    espacio_id: int,
    fecha: date,
    hora_inicio: int,
    hora_fin: int,
    ahora: datetime | None = None,
) -> Reserva:
    ahora = ahora or datetime.now(UTC)
    validar_fecha(fecha, ahora)

    # Siempre en este orden (cliente y luego espacio) para evitar interbloqueos.
    # La fila del espacio es la misma que toman los bloqueos del dueño
    bd.execute(select(Usuario.id).where(Usuario.id == cliente_id).with_for_update())
    espacio = bd.scalar(
        consulta_visibles().where(Espacio.id == espacio_id).with_for_update(of=Espacio)
    )
    if not espacio:
        raise ReservaRechazada("Este espacio no está disponible")

    # Si no, la restricción de la base seguiría contando las vencidas
    vencer_reservas(bd, ahora, espacio_id)

    sin_pagar = bd.scalars(
        select(Reserva.id).where(
            Reserva.cliente_id == cliente_id,
            Reserva.estado == EstadoReserva.PENDIENTE_PAGO,
            Reserva.vence_en > ahora,
        )
    ).all()
    if len(sin_pagar) >= MAX_SIN_PAGAR:
        raise ReservaRechazada(f"Ya tienes {MAX_SIN_PAGAR} reservas sin pagar")

    precio = precio_si_libre(bd, espacio, fecha, hora_inicio, hora_fin, ahora)

    reserva = Reserva(
        espacio_id=espacio_id,
        cliente_id=cliente_id,
        inicio=momento(fecha, hora_inicio),
        fin=momento(fecha, hora_fin),
        estado=EstadoReserva.PENDIENTE_PAGO,
        # El precio sale de la base de datos, nunca de lo que mande el navegador
        precio_total=precio,
        vence_en=ahora + timedelta(minutes=MINUTOS_PARA_PAGAR),
    )
    bd.add(reserva)
    confirmar_cambios(bd)
    return reserva


def confirmar_cambios(bd: Session) -> None:
    try:
        bd.commit()
    except IntegrityError:
        # Última barrera: la restricción EXCLUDE
        bd.rollback()
        raise ReservaRechazada("Ese horario ya no está disponible") from None
