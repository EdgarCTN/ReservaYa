import os
from pathlib import Path

# Antes de importar la app: las pruebas no usan la cola ni envían correos de verdad,
# aunque el .env tenga la clave de Brevo
os.environ["REDIS_URL"] = os.environ["BREVO_API_KEY"] = ""

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import text
from sqlalchemy.orm import Session

from app import limites
from app.config import obtener_ajustes
from app.db import crear_motor

RAIZ = Path(__file__).resolve().parents[1]


@pytest.fixture(autouse=True)
def sin_intentos_previos():
    limites.vaciar()


@pytest.fixture(scope="session")
def config_alembic():
    """Crea una base aparte para pruebas y le aplica las migraciones."""
    url = obtener_ajustes().url_bd
    nombre = f"{url.database}_pruebas"
    with crear_motor(url).connect().execution_options(isolation_level="AUTOCOMMIT") as conexion:
        # Se recrea cada vez para que no queden restos de una corrida anterior
        conexion.execute(text(f'DROP DATABASE IF EXISTS "{nombre}" WITH (FORCE)'))
        conexion.execute(text(f'CREATE DATABASE "{nombre}"'))
    config = Config(RAIZ / "alembic.ini")
    config.attributes["url"] = url.set(database=nombre)
    command.upgrade(config, "head")
    return config


@pytest.fixture(scope="session")
def motor(config_alembic):
    motor = crear_motor(config_alembic.attributes["url"])
    yield motor
    motor.dispose()


@pytest.fixture
def sesion(motor):
    # Cada prueba corre dentro de una transacción que se deshace al final
    with motor.connect() as conexion:
        transaccion = conexion.begin()
        with Session(conexion, join_transaction_mode="create_savepoint") as sesion:
            yield sesion
        transaccion.rollback()
