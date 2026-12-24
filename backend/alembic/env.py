from alembic import context

from app import modelos  # noqa: F401  (registra las tablas)
from app.config import obtener_ajustes
from app.db import Base, crear_motor

# Las pruebas pasan su propia URL para no tocar la base de desarrollo
url = context.config.attributes.get("url") or obtener_ajustes().url_bd

with crear_motor(url).connect() as conexion:
    context.configure(connection=conexion, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()
