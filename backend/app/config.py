from functools import lru_cache

from pydantic_settings import BaseSettings


class Ajustes(BaseSettings):
    nombre_app: str = "ReservaYa"
    entorno: str = "desarrollo"
    # Texto separado por comas: es más fácil de escribir en Render que una lista JSON
    cors_origenes: str = "http://localhost:5173"

    @property
    def lista_cors(self) -> list[str]:
        return [o.strip() for o in self.cors_origenes.split(",") if o.strip()]


@lru_cache
def obtener_ajustes() -> Ajustes:
    return Ajustes()
