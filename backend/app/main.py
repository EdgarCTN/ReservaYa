from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import auth, bloqueos, categorias, espacios, fotos, salud
from app.config import obtener_ajustes

ajustes = obtener_ajustes()

app = FastAPI(title=ajustes.nombre_app, docs_url="/api/docs", openapi_url="/api/openapi.json")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ajustes.lista_cors,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(salud.router, prefix="/api")
for modulo in (auth, categorias, espacios, fotos, bloqueos):
    app.include_router(modulo.router, prefix="/api")
