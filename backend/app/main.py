import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import (
    admin,
    auth,
    bloqueos,
    busqueda,
    calificaciones,
    categorias,
    dueno,
    espacios,
    fotos,
    reclamos,
    reservas,
    salud,
)
from app.config import obtener_ajustes
from app.proteccion import Proteccion
from app.tareas import ejecutar_periodicamente

ajustes = obtener_ajustes()


@asynccontextmanager
async def ciclo_de_vida(_: FastAPI):
    # Con Redis lo hace Celery beat. Sin él (Render gratis), la propia API
    tarea = None if ajustes.redis_url else asyncio.create_task(ejecutar_periodicamente())
    yield
    if tarea:
        tarea.cancel()


app = FastAPI(
    title=ajustes.nombre_app,
    lifespan=ciclo_de_vida,
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)
app.add_middleware(Proteccion)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ajustes.lista_cors,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(salud.router, prefix="/api")
for modulo in (
    auth,
    categorias,
    busqueda,
    espacios,
    fotos,
    bloqueos,
    reservas,
    dueno,
    calificaciones,
    reclamos,
    admin,
):
    app.include_router(modulo.router, prefix="/api")
