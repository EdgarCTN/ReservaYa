from datetime import date
from decimal import Decimal
from typing import Annotated

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    StringConstraints,
    model_validator,
)

from app.atributos import CampoAtributo
from app.modelos import EstadoEspacio, EstadoReserva, Rol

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


def texto(minimo: int, maximo: int):
    return Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=minimo, max_length=maximo)
    ]


Precio = Annotated[Decimal, Field(gt=0, max_digits=10, decimal_places=2)]


class CategoriaDatos(Entrada):
    nombre: texto(2, 80)
    slug: Annotated[str, Field(pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$", max_length=80)]
    esquema_atributos: dict[str, CampoAtributo] = {}
    activa: bool = True


class CategoriaPublica(CategoriaDatos):
    model_config = ConfigDict(from_attributes=True, extra="ignore")

    id: int


class EspacioDatos(Entrada):
    categoria_id: int
    nombre: texto(3, 120)
    descripcion: texto(10, 2000)
    distrito: texto(2, 80)
    direccion: texto(5, 200)
    capacidad: Annotated[int, Field(gt=0, le=10_000)]
    precio_hora: Precio
    atributos: dict[str, str | bool | int | float] = {}
    servicios: Annotated[list[texto(1, 50)], Field(max_length=30)] = []
    normas: texto(0, 2000) = ""


class Tramo(Entrada):
    model_config = ConfigDict(from_attributes=True, extra="forbid")

    dia_semana: Annotated[int, Field(ge=0, le=6)]
    hora_inicio: Annotated[int, Field(ge=0, le=23)]
    hora_fin: Annotated[int, Field(ge=1, le=24)]

    @model_validator(mode="after")
    def horas_en_orden(self):
        if self.hora_fin <= self.hora_inicio:
            raise ValueError("La hora final debe ser mayor que la inicial")
        return self


class Franja(Tramo):
    precio_hora: Precio


class FotoPublica(BaseModel):
    id: int
    url: str


class EspacioResumen(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    categoria_id: int
    nombre: str
    distrito: str
    capacidad: int
    precio_hora: Decimal
    estado: EstadoEspacio


class EspacioDetalle(EspacioResumen):
    descripcion: str
    direccion: str
    atributos: dict
    servicios: list[str]
    normas: str
    motivo_rechazo: str | None
    fotos: list[FotoPublica] = []
    horarios: list[Tramo] = []
    franjas: list[Franja] = []


class BloqueoDatos(Entrada):
    # Con zona horaria obligatoria, para no confundir la hora de Lima con UTC
    inicio: AwareDatetime
    fin: AwareDatetime
    motivo: texto(0, 200) = ""

    @model_validator(mode="after")
    def fechas_en_orden(self):
        if self.fin <= self.inicio:
            raise ValueError("El final debe ser posterior al inicio")
        return self


class BloqueoPublico(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    inicio: AwareDatetime
    fin: AwareDatetime
    motivo: str


class Resultado(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    categoria_id: int
    nombre: str
    distrito: str
    capacidad: int
    precio_hora: Decimal
    foto: str | None = None
    # Solo cuando se busca con fecha y hora
    precio_total: Decimal | None = None


class PaginaResultados(BaseModel):
    total: int
    por_pagina: int
    resultados: list[Resultado]


class HoraLibre(BaseModel):
    hora: int
    precio: Decimal


class Disponibilidad(BaseModel):
    fecha: date
    horas: list[HoraLibre]


class ReservaDatos(Entrada):
    espacio_id: int
    # Fecha y horas de Lima. El servidor las convierte a UTC
    fecha: date
    hora_inicio: Annotated[int, Field(ge=0, le=23)]
    hora_fin: Annotated[int, Field(ge=1, le=24)]

    @model_validator(mode="after")
    def horas_en_orden(self):
        if self.hora_fin <= self.hora_inicio:
            raise ValueError("La hora final debe ser mayor que la inicial")
        return self


class ReservaPublica(BaseModel):
    id: int
    espacio_id: int
    espacio: str
    inicio: AwareDatetime
    fin: AwareDatetime
    estado: EstadoReserva
    precio_total: Decimal
    vence_en: AwareDatetime | None
    presencial: bool
    tiene_comprobante: bool
    motivo_rechazo: str | None
    monto_reembolso: Decimal | None
    # Calculados por el servidor para que la pantalla no repita las reglas
    reembolso_si_cancela: Decimal | None
    puede_reprogramar: bool
    datos_pago: str | None
    puede_calificar: bool
    puntuacion: int | None


class HorarioNuevo(Entrada):
    fecha: date
    hora_inicio: Annotated[int, Field(ge=0, le=23)]
    hora_fin: Annotated[int, Field(ge=1, le=24)]

    @model_validator(mode="after")
    def horas_en_orden(self):
        if self.hora_fin <= self.hora_inicio:
            raise ValueError("La hora final debe ser mayor que la inicial")
        return self


class Presencial(HorarioNuevo):
    espacio_id: int
    nombre_contacto: texto(2, 120)


class Rechazo(Entrada):
    motivo: texto(3, 200)


class DatosPago(Entrada):
    datos_pago: texto(0, 300)


class ReservaDueno(ReservaPublica):
    cliente: str
    metodo: str | None
    numero_operacion: str | None


class CalificacionDatos(Entrada):
    puntuacion: Annotated[int, Field(ge=1, le=5)]
    comentario: texto(0, 500) = ""


class Opinion(BaseModel):
    autor: str
    puntuacion: int
    comentario: str
    creado_en: AwareDatetime


class Opiniones(BaseModel):
    promedio: float | None
    total: int
    opiniones: list[Opinion]


class ReclamoDatos(Entrada):
    asunto: texto(3, 120)
    mensaje: texto(10, 2000)
    reserva_id: int | None = None


class ReclamoPublico(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    reserva_id: int | None
    asunto: str
    mensaje: str
    respuesta: str | None
    creado_en: AwareDatetime
    resuelto_en: AwareDatetime | None


class ReclamoAdmin(ReclamoPublico):
    usuario: str
    correo: str


class Respuesta(Entrada):
    respuesta: texto(3, 2000)


class UsuarioAdmin(UsuarioPublico):
    activo: bool


class Aprobacion(Entrada):
    aprobado: bool


class Activacion(Entrada):
    activo: bool


class EventoCalendario(BaseModel):
    tipo: str
    id: int
    espacio_id: int
    espacio: str
    inicio: AwareDatetime
    fin: AwareDatetime
    titulo: str
    estado: EstadoReserva | None = None


class Cifras(BaseModel):
    reservas: int = 0
    horas_reservadas: int = 0
    horas_disponibles: int = 0
    ocupacion: float = 0
    ingresos: Decimal = Decimal("0.00")


class CifrasEspacio(Cifras):
    espacio_id: int
    espacio: str


class Reporte(BaseModel):
    desde: date
    hasta: date
    total: Cifras
    espacios: list[CifrasEspacio]
