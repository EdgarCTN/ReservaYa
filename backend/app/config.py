from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings
from sqlalchemy import URL


class Ajustes(BaseSettings):
    nombre_app: str = "ReservaYa"
    entorno: str = "desarrollo"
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
    proxies_de_confianza: int = 0
    db_host: str = "localhost"
    postgres_user: str = "reservaya"
    postgres_password: str = ""
    postgres_db: str = "reservaya"

    @property
    def url_bd(self) -> URL:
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
