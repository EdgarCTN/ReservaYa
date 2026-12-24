from typing import Annotated

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints

from app.modelos import Rol

Clave = Annotated[str, Field(min_length=8, max_length=128)]
# Al entrar no se valida el formato: basta con que coincida con una cuenta
CorreoBuscado = Annotated[
    str, StringConstraints(strip_whitespace=True, to_lower=True, max_length=254)
]


class Entrada(BaseModel):
    # Rechaza campos de más, por ejemplo un "rol" enviado a mano
    model_config = ConfigDict(extra="forbid")


class Registro(Entrada):
    nombre: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=120)]
    correo: EmailStr
    clave: Clave
    quiere_publicar: bool = False


class Credenciales(Entrada):
    correo: CorreoBuscado
    clave: Annotated[str, Field(max_length=128)]


class PedirRecuperacion(Entrada):
    correo: CorreoBuscado


class Restablecer(Entrada):
    token: Annotated[str, Field(max_length=200)]
    clave: Clave


class UsuarioPublico(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre: str
    correo: str
    rol: Rol
    dueno_aprobado: bool


class Mensaje(BaseModel):
    mensaje: str
