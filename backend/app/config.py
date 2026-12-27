import os
from functools import lru_cache
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL, make_url
from sqlalchemy.exc import ArgumentError


class Ajustes(BaseSettings):
    # Sin esto, un error de configuración escribe las claves en los registros
    model_config = SettingsConfigDict(hide_input_in_errors=True)

    nombre_app: str = "ReservaYa"
    # Solo estos dos, para que una errata no deje el servicio a medias
    entorno: Literal["desarrollo", "produccion"] = "desarrollo"
    # Texto separado por comas: es más fácil de escribir en Render que una lista JSON
    cors_origenes: str = "http://localhost:5173"

    # Sin valor por defecto: es preferible no arrancar a firmar tokens con una clave conocida
    jwt_secreto: str = Field(min_length=32)
    minutos_sesion: int = 60
    minutos_recuperacion: int = 30
    url_frontend: str = "http://localhost:5173"
    # Solo para los usuarios ficticios de desarrollo
    clave_ejemplo: str = ""
    # Con CLOUDINARY_URL las fotos van a Cloudinary; sin ella, a una carpeta local
    cloudinary_url: str = ""
    carpeta_archivos: str = "uploads"
    # Con REDIS_URL se usa Celery; vacía, las tareas corren dentro de la API
    redis_url: str = ""
    # Sin estas dos no se envía nada: en desarrollo el correo sale en los registros
    brevo_api_key: str = ""
    correo_remitente: str = ""
    # Cuántos proxies propios hay delante, para saber la IP real del cliente
    proxies_de_confianza: int = Field(0, ge=0, le=5)
    # Solo en producción: cadena completa de la base (Neon). Si está, manda sobre lo de abajo
    database_url: str = ""
    # Vercel lo añade a cada petición. Con él se rechaza a quien vaya directo a Render
    secreto_origen: str = ""
    # Cada consulta despierta la base gratuita de Neon, así que en producción se espacian
    minutos_entre_tareas: int = Field(1, ge=1, le=1440)
    db_host: str = "localhost"
    postgres_user: str = "reservaya"
    postgres_password: str = ""
    postgres_db: str = "reservaya"

    @model_validator(mode="after")
    def produccion_segura(self):
        """Es preferible no arrancar a publicar con valores de desarrollo."""
        if self.entorno != "produccion":
            # Render define RENDER=true. Ahí el modo desarrollo dejaría la cookie sin Secure
            if os.environ.get("RENDER"):
                raise ValueError("En Render hay que definir ENTORNO=produccion")
            return self

        fallos = []
        # Una clave aleatoria usa muchos caracteres distintos; "aaaa..." o una frase de ejemplo no
        if len(set(self.jwt_secreto)) < 10 or "cambia" in self.jwt_secreto.lower():
            fallos.append("JWT_SECRETO debe ser aleatorio (openssl rand -hex 32)")
        if self.database_url:
            if self.url_bd.query.get("sslmode") not in ("require", "verify-ca", "verify-full"):
                fallos.append("DATABASE_URL debe llevar sslmode=require")
        elif len(self.postgres_password) < 12 or "cambia" in self.postgres_password.lower():
            fallos.append("POSTGRES_PASSWORD debe tener 12 caracteres o más y no ser de ejemplo")
        if len(self.secreto_origen) < 32:
            fallos.append("SECRETO_ORIGEN debe tener 32 caracteres o más (openssl rand -hex 32)")
        if not self.url_frontend.startswith("https://"):
            fallos.append("URL_FRONTEND debe empezar con https://")
        if not all(origen.startswith("https://") for origen in self.lista_cors):
            fallos.append("CORS_ORIGENES solo admite direcciones https://")
        if fallos:
            raise ValueError(". ".join(fallos))
        return self

    @property
    def url_bd(self) -> URL:
        if self.database_url:
            try:
                url = make_url(self.database_url.strip())
            except ArgumentError:
                # El error original repite la cadena, con la clave incluida
                raise ValueError("DATABASE_URL no tiene un formato válido") from None
            return url.set(drivername="postgresql+psycopg")
        # URL.create escapa la clave, así un @ o un / no rompen la conexión
        return URL.create(
            "postgresql+psycopg",
            username=self.postgres_user,
            password=self.postgres_password,
            host=self.db_host,
            port=5432,
            database=self.postgres_db,
        )

    @property
    def lista_cors(self) -> list[str]:
        return [o.strip() for o in self.cors_origenes.split(",") if o.strip()]


@lru_cache
def obtener_ajustes() -> Ajustes:
    return Ajustes()
