"""Calendario y cifras del dueño. Las fechas son días de Lima, ambos incluidos."""

from collections import defaultdict
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.esquemas import Cifras, CifrasEspacio, EventoCalendario, Reporte
from app.modelos import (
    ESTADOS_ACTIVOS,
    Bloqueo,
    Comprobante,
    Espacio,
    EstadoReserva,
    Horario,
    Reserva,
    Usuario,
)
from app.reservas import LIMA, momento


def espacios_del_dueno(bd: Session, dueno_id: int, espacio_id: int | None) -> dict[int, Espacio]:
    # Filtrar por dueño aquí protege todo lo demás: un espacio ajeno no devuelve nada
    consulta = select(Espacio).where(Espacio.dueno_id == dueno_id).order_by(Espacio.nombre)
    if espacio_id is not None:
        consulta = consulta.where(Espacio.id == espacio_id)
    return {e.id: e for e in bd.scalars(consulta)}


def en_rango(bd: Session, modelo, ids, desde: date, hasta: date):
    return bd.scalars(
        select(modelo)
        .where(
            modelo.espacio_id.in_(ids),
            modelo.inicio < momento(hasta, 24),
            modelo.fin > momento(desde, 0),
        )
        .order_by(modelo.inicio)
    ).all()


def calendario(
    bd: Session, dueno_id: int, desde: date, hasta: date, espacio_id: int | None
) -> list[EventoCalendario]:
    espacios = espacios_del_dueno(bd, dueno_id, espacio_id)
    ahora = datetime.now(UTC)
    eventos = []
    for r in en_rango(bd, Reserva, espacios, desde, hasta):
        vencida = r.estado == EstadoReserva.PENDIENTE_PAGO and r.vence_en <= ahora
        if r.estado not in ESTADOS_ACTIVOS or vencida:
            continue
        titulo = bd.get(Usuario, r.cliente_id).nombre if r.cliente_id else r.nombre_contacto
        eventos.append(("reserva", r, titulo, r.estado))
    for b in en_rango(bd, Bloqueo, espacios, desde, hasta):
        eventos.append(("bloqueo", b, b.motivo or "Bloqueado", None))

    return [
        EventoCalendario(
            tipo=tipo,
            id=x.id,
            espacio_id=x.espacio_id,
            espacio=espacios[x.espacio_id].nombre,
            inicio=x.inicio,
            fin=x.fin,
            titulo=titulo,
            estado=estado,
        )
        for tipo, x, titulo, estado in sorted(eventos, key=lambda e: e[1].inicio)
    ]


def horas_de(inicio: datetime, fin: datetime, desde: date, hasta: date):
    """Las horas (día, hora) de Lima que toca un intervalo, recortado al rango pedido."""
    actual = max(inicio, momento(desde, 0)).astimezone(LIMA)
    actual = actual.replace(minute=0, second=0, microsecond=0)
    limite = min(fin, momento(hasta, 24))
    while actual < limite:
        yield actual.date(), actual.hour
        actual += timedelta(hours=1)


def ingreso(reserva: Reserva, pagadas: set[int]) -> Decimal:
    if reserva.estado == EstadoReserva.CONFIRMADA:
        return reserva.precio_total
    # De una cancelada solo queda lo que no se devuelve, y solo si llegó a pagar
    if (
        reserva.estado == EstadoReserva.CANCELADA
        and reserva.id in pagadas
        and reserva.monto_reembolso is not None
    ):
        return reserva.precio_total - reserva.monto_reembolso
    return Decimal("0.00")


def con_ocupacion(cifras: Cifras) -> Cifras:
    if cifras.horas_disponibles:
        cifras.ocupacion = round(100 * cifras.horas_reservadas / cifras.horas_disponibles, 1)
    return cifras


def reporte(
    bd: Session, dueno_id: int, desde: date, hasta: date, espacio_id: int | None
) -> Reporte:
    espacios = espacios_del_dueno(bd, dueno_id, espacio_id)
    reservas = en_rango(bd, Reserva, espacios, desde, hasta)
    pagadas = set(
        bd.scalars(
            select(Comprobante.reserva_id).where(
                Comprobante.reserva_id.in_([r.id for r in reservas])
            )
        )
    )
    abiertas = defaultdict(set)
    for h in bd.scalars(select(Horario).where(Horario.espacio_id.in_(espacios))):
        abiertas[h.espacio_id, h.dia_semana].update(range(h.hora_inicio, h.hora_fin))
    bloqueadas = defaultdict(set)
    for b in en_rango(bd, Bloqueo, espacios, desde, hasta):
        bloqueadas[b.espacio_id].update(horas_de(b.inicio, b.fin, desde, hasta))

    total, filas = Cifras(), []
    dias = [desde + timedelta(days=i) for i in range((hasta - desde).days + 1)]
    for espacio in espacios.values():
        fila = CifrasEspacio(espacio_id=espacio.id, espacio=espacio.nombre)
        usadas = set()
        for r in (r for r in reservas if r.espacio_id == espacio.id):
            # El dinero se cuenta en el día en que empieza, para no repetirlo en dos meses
            if desde <= r.inicio.astimezone(LIMA).date() <= hasta:
                fila.ingresos += ingreso(r, pagadas)
                fila.reservas += r.estado == EstadoReserva.CONFIRMADA
            if r.estado == EstadoReserva.CONFIRMADA:
                usadas.update(horas_de(r.inicio, r.fin, desde, hasta))
        disponibles = {
            (dia, hora) for dia in dias for hora in abiertas[espacio.id, dia.weekday()]
        } - bloqueadas[espacio.id]
        fila.horas_reservadas = len(usadas)
        # Se suman las usadas por si el horario cambió después: nunca pasa de 100%
        fila.horas_disponibles = len(disponibles | usadas)
        filas.append(con_ocupacion(fila))
        for campo in ("reservas", "horas_reservadas", "horas_disponibles", "ingresos"):
            setattr(total, campo, getattr(total, campo) + getattr(fila, campo))

    return Reporte(desde=desde, hasta=hasta, total=con_ocupacion(total), espacios=filas)
