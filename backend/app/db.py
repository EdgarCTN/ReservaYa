from sqlalchemy import URL, Engine, MetaData, create_engine
from sqlalchemy.orm import DeclarativeBase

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
