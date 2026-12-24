from collections.abc import Iterator
from functools import lru_cache

from sqlalchemy import URL, Engine, MetaData, create_engine
from sqlalchemy.orm import DeclarativeBase, Session

from app.config import obtener_ajustes

# Nombres fijos para que las migraciones siempre sepan cómo se llama cada restricción
CONVENCION = {
    "ix": "ix_%(table_name)s_%(column_0_name)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=CONVENCION)


def crear_motor(url: URL) -> Engine:
    # La sesión siempre en UTC. La conversión a hora de Lima es cosa de la interfaz
    return create_engine(url, pool_pre_ping=True, connect_args={"options": "-c timezone=utc"})


@lru_cache
def motor_app() -> Engine:
    return crear_motor(obtener_ajustes().url_bd)


def obtener_sesion() -> Iterator[Session]:
    with Session(motor_app()) as sesion:
        yield sesion
