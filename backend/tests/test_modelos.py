from datetime import UTC, datetime, timedelta

import pytest
from alembic import command
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.datos_ejemplo import cargar
from app.modelos import Espacio, EstadoReserva, Horario, Reserva

BASE = datetime(2030, 3, 4, 15, tzinfo=UTC)


@pytest.fixture
def espacios(sesion):
    cargar(sesion)
    return sesion.scalars(select(Espacio.id).order_by(Espacio.id)).all()


def reserva(espacio_id, desde, hasta, estado=EstadoReserva.CONFIRMADA):
    return Reserva(
        espacio_id=espacio_id,
        nombre_contacto="Prueba",
        inicio=BASE + timedelta(hours=desde),
        fin=BASE + timedelta(hours=hasta),
        estado=estado,
        precio_total=100,
        vence_en=BASE,
    )


@pytest.mark.parametrize(
    "estado", [EstadoReserva.PENDIENTE_PAGO, EstadoReserva.EN_REVISION, EstadoReserva.CONFIRMADA]
)
def test_rechaza_reservas_cruzadas(sesion, espacios, estado):
    sesion.add(reserva(espacios[0], 0, 2, estado))
    sesion.flush()
    sesion.add(reserva(espacios[0], 1, 3))

    with pytest.raises(IntegrityError, match="ex_reservas_sin_cruces"):
        sesion.flush()


@pytest.mark.parametrize(
    "estado", [EstadoReserva.CANCELADA, EstadoReserva.RECHAZADA, EstadoReserva.VENCIDA]
)
def test_una_reserva_inactiva_libera_el_horario(sesion, espacios, estado):
    sesion.add_all([reserva(espacios[0], 0, 2, estado), reserva(espacios[0], 0, 2)])
    sesion.flush()


def test_permite_horas_seguidas_y_otro_espacio(sesion, espacios):
    sesion.add_all(
        [reserva(espacios[0], 0, 2), reserva(espacios[0], 2, 3), reserva(espacios[1], 0, 2)]
    )
    sesion.flush()


def test_rechaza_horarios_cruzados(sesion, espacios):
    sesion.add(Horario(espacio_id=espacios[0], dia_semana=0, hora_inicio=10, hora_fin=12))

    with pytest.raises(IntegrityError, match="ex_horarios_sin_cruces"):
        sesion.flush()


def test_los_datos_de_ejemplo_no_se_duplican(sesion, espacios):
    assert cargar(sesion) is False
    assert sesion.scalar(select(func.count()).select_from(Espacio)) == 4


def test_los_modelos_coinciden_con_las_migraciones(config_alembic):
    command.check(config_alembic)


def test_la_migracion_se_puede_deshacer(config_alembic):
    command.downgrade(config_alembic, "base")
    command.upgrade(config_alembic, "head")
