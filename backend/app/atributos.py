"""Atributos propios de cada categoría: se definen en la base, no en el código."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, model_validator


class CampoAtributo(BaseModel):
    model_config = ConfigDict(extra="forbid")

    tipo: Literal["texto", "numero", "booleano"]
    obligatorio: bool = False
    opciones: list[str] | None = None

    @model_validator(mode="after")
    def opciones_solo_en_texto(self):
        if self.opciones is not None and (self.tipo != "texto" or not self.opciones):
            raise ValueError("Las opciones solo van en campos de texto y no pueden estar vacías")
        return self


def error_de_atributos(esquema: dict, valores: dict) -> str | None:
    """Devuelve el primer problema encontrado, o None si todo cumple el esquema."""
    for nombre in valores:
        if nombre not in esquema:
            return f"El atributo '{nombre}' no existe en esta categoría"

    for nombre, campo in esquema.items():
        if nombre not in valores:
            if campo.get("obligatorio"):
                return f"Falta el atributo '{nombre}'"
            continue
        valor = valores[nombre]
        # bool es subclase de int en Python, por eso se descarta aparte
        correcto = {
            "texto": isinstance(valor, str) and 0 < len(valor) <= 100,
            "numero": isinstance(valor, int | float) and not isinstance(valor, bool),
            "booleano": isinstance(valor, bool),
        }[campo["tipo"]]
        if not correcto:
            return f"El atributo '{nombre}' debe ser de tipo {campo['tipo']}"
        if campo.get("opciones") and valor not in campo["opciones"]:
            return f"'{valor}' no es una opción válida para '{nombre}'"
    return None
