"""Peticiones simultáneas de verdad: cada hilo usa su propia conexión y hace commit."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from threading import Barrier

import pytest
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.datos_ejemplo import cargar
from app.db import Base
from app.modelos import Espacio, EstadoReserva, Reserva, Usuario
from app.reservas import LIMA, ReservaRechazada, crear_reserva, momento

FECHA = datetime.now(LIMA).date() + timedelta(days=20)
HILOS = 8


@pytest.fixture
def ids(motor):
    with Session(motor) as bd:
        cargar(bd)
        clientes = [
            Usuario(nombre="C", correo=f"c{i}@ejemplo.test", clave_hash="x") for i in range(HILOS)
        ]
        bd.add_all(clientes)
        bd.commit()
        datos = bd.scalar(select(func.min(Espacio.id))), [c.id for c in clientes]
    # La sesión se cierra antes: una transacción abierta dejaría esperando al TRUNCATE
    yield datos
    # Estos datos sí se guardaron, así que se borran para no afectar otras pruebas
    tablas = ", ".join(t.name for t in Base.metadata.sorted_tables)
    with motor.begin() as conexion:
        conexion.execute(text(f"TRUNCATE {tablas} RESTART IDENTITY CASCADE"))


def a_la_vez(accion) -> list:
    salida = Barrier(HILOS)

    def correr(i):
        salida.wait()
        return accion(i)

    with ThreadPoolExecutor(HILOS) as hilos:
        return list(hilos.map(correr, range(HILOS)))


def activas_de_ese_dia(motor) -> int:
    with Session(motor) as bd:
        return bd.scalar(
            select(func.count())
            .select_from(Reserva)
            .where(Reserva.inicio >= momento(FECHA, 0), Reserva.inicio < momento(FECHA, 24))
        )


def test_de_varios_clientes_a_la_vez_solo_uno_reserva(motor, ids):
    espacio_id, clientes = ids

    def intentar(i):
        with Session(motor) as bd:
            try:
                # Horarios distintos que se pisan entre sí
                crear_reserva(bd, clientes[i], espacio_id, FECHA, 10 + i % 2, 13)
                return "ok"
            except ReservaRechazada:
                return "rechazada"

    assert sorted(a_la_vez(intentar)) == ["ok"] + ["rechazada"] * (HILOS - 1)
    assert activas_de_ese_dia(motor) == 1


def test_la_base_impide_el_cruce_sin_ayuda_del_backend(motor, ids):
    espacio_id, _ = ids

    def insertar(_):
        with Session(motor) as bd:
            bd.add(
                Reserva(
                    espacio_id=espacio_id,
                    nombre_contacto="Directo",
                    inicio=momento(FECHA, 10),
                    fin=momento(FECHA, 11),
                    estado=EstadoReserva.CONFIRMADA,
                    precio_total=1,
                )
            )
            try:
                bd.commit()
                return "ok"
            except IntegrityError:
                return "rechazada"

    assert a_la_vez(insertar).count("ok") == 1


def test_un_cliente_no_supera_el_limite_en_paralelo(motor, ids):
    espacio_id, clientes = ids

    def intentar(i):
        with Session(motor) as bd:
            try:
                crear_reserva(bd, clientes[0], espacio_id, FECHA, 8 + i, 9 + i)
                return "ok"
            except ReservaRechazada:
                return "rechazada"

    assert a_la_vez(intentar).count("ok") == 3
