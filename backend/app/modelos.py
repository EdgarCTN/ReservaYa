from datetime import datetime
from decimal import Decimal
from enum import StrEnum

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, ExcludeConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class Rol(StrEnum):
    CLIENTE = "cliente"
    DUENO = "dueno"
    ADMIN = "admin"


class EstadoEspacio(StrEnum):
    PENDIENTE = "pendiente"
    APROBADO = "aprobado"
    RECHAZADO = "rechazado"


class EstadoReserva(StrEnum):
    PENDIENTE_PAGO = "pendiente_pago"
    EN_REVISION = "en_revision"
    CONFIRMADA = "confirmada"
    RECHAZADA = "rechazada"
    CANCELADA = "cancelada"
    VENCIDA = "vencida"


# Las que ocupan el horario. Si cambian, hace falta una migración nueva
ESTADOS_ACTIVOS = (
    EstadoReserva.PENDIENTE_PAGO,
    EstadoReserva.EN_REVISION,
    EstadoReserva.CONFIRMADA,
)


def en_lista(columna: str, valores) -> str:
    return f"{columna} IN ({', '.join(repr(str(v)) for v in valores)})"


FECHA = DateTime(timezone=True)


class Usuario(Base):
    __tablename__ = "usuarios"
    __table_args__ = (
        CheckConstraint(en_lista("rol", Rol), name="rol"),
        CheckConstraint("correo = lower(correo)", name="correo_minusculas"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(120))
    correo: Mapped[str] = mapped_column(String(254), unique=True)
    clave_hash: Mapped[str] = mapped_column(String(255))
    rol: Mapped[str] = mapped_column(String(20), server_default=Rol.CLIENTE)
    activo: Mapped[bool] = mapped_column(server_default=text("true"))
    dueno_aprobado: Mapped[bool] = mapped_column(server_default=text("false"))
    # Solo para dueños: a dónde pagar. Se muestra a quien tiene una reserva
    datos_pago: Mapped[str] = mapped_column(String(300), server_default="")
    # Al subirlo, los tokens ya emitidos dejan de valer
    version_sesion: Mapped[int] = mapped_column(server_default=text("0"))
    creado_en: Mapped[datetime] = mapped_column(FECHA, server_default=func.now())


class TokenRecuperacion(Base):
    __tablename__ = "tokens_recuperacion"

    id: Mapped[int] = mapped_column(primary_key=True)
    usuario_id: Mapped[int] = mapped_column(
        ForeignKey("usuarios.id", ondelete="CASCADE"), index=True
    )
    # Solo se guarda el hash, así una copia de la base no sirve para cambiar claves
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expira_en: Mapped[datetime] = mapped_column(FECHA)
    usado_en: Mapped[datetime | None] = mapped_column(FECHA)


class Categoria(Base):
    __tablename__ = "categorias"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(80), unique=True)
    slug: Mapped[str] = mapped_column(String(80), unique=True)
    # Qué atributos propios acepta la categoría. Se valida en el backend
    esquema_atributos: Mapped[dict] = mapped_column(JSONB, server_default=text("'{}'::jsonb"))
    activa: Mapped[bool] = mapped_column(server_default=text("true"))


class Espacio(Base):
    __tablename__ = "espacios"
    __table_args__ = (
        CheckConstraint("capacidad > 0", name="capacidad"),
        CheckConstraint("precio_hora > 0", name="precio"),
        CheckConstraint(en_lista("estado", EstadoEspacio), name="estado"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    dueno_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"), index=True)
    categoria_id: Mapped[int] = mapped_column(ForeignKey("categorias.id"), index=True)
    nombre: Mapped[str] = mapped_column(String(120))
    descripcion: Mapped[str] = mapped_column(Text)
    distrito: Mapped[str] = mapped_column(String(80), index=True)
    direccion: Mapped[str] = mapped_column(String(200))
    capacidad: Mapped[int]
    # Precio base. Las franjas lo reemplazan en ciertos días y horas
    precio_hora: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    atributos: Mapped[dict] = mapped_column(JSONB, server_default=text("'{}'::jsonb"))
    servicios: Mapped[list] = mapped_column(JSONB, server_default=text("'[]'::jsonb"))
    normas: Mapped[str] = mapped_column(Text, server_default="")
    estado: Mapped[str] = mapped_column(String(20), server_default=EstadoEspacio.PENDIENTE)
    creado_en: Mapped[datetime] = mapped_column(FECHA, server_default=func.now())
    # Lo escribe el administrador para que el dueño sepa qué corregir
    motivo_rechazo: Mapped[str | None] = mapped_column(String(200))


class Foto(Base):
    __tablename__ = "fotos"

    id: Mapped[int] = mapped_column(primary_key=True)
    espacio_id: Mapped[int] = mapped_column(
        ForeignKey("espacios.id", ondelete="CASCADE"), index=True
    )
    ruta: Mapped[str] = mapped_column(String(300))
    orden: Mapped[int] = mapped_column(server_default=text("0"))


class TramoSemanal:
    """Columnas comunes de horarios y franjas: día (0 es lunes) y horas locales de Lima."""

    id: Mapped[int] = mapped_column(primary_key=True)
    espacio_id: Mapped[int] = mapped_column(ForeignKey("espacios.id", ondelete="CASCADE"))
    dia_semana: Mapped[int]
    hora_inicio: Mapped[int]
    # 24 significa medianoche, algo que el tipo time de Python no puede representar
    hora_fin: Mapped[int]


def reglas_tramo(tabla: str):
    return (
        CheckConstraint("dia_semana BETWEEN 0 AND 6", name="dia"),
        CheckConstraint(
            "hora_inicio >= 0 AND hora_fin <= 24 AND hora_inicio < hora_fin", name="horas"
        ),
        ExcludeConstraint(
            ("espacio_id", "="),
            ("dia_semana", "="),
            (text("int4range(hora_inicio, hora_fin)"), "&&"),
            name=f"ex_{tabla}_sin_cruces",
            using="gist",
        ),
    )


class Horario(TramoSemanal, Base):
    __tablename__ = "horarios"
    __table_args__ = reglas_tramo("horarios")


class FranjaPrecio(TramoSemanal, Base):
    __tablename__ = "franjas_precio"
    __table_args__ = (
        CheckConstraint("precio_hora > 0", name="precio"),
        *reglas_tramo("franjas_precio"),
    )

    precio_hora: Mapped[Decimal] = mapped_column(Numeric(10, 2))


class Bloqueo(Base):
    __tablename__ = "bloqueos"
    __table_args__ = (CheckConstraint("fin > inicio", name="fechas"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    espacio_id: Mapped[int] = mapped_column(
        ForeignKey("espacios.id", ondelete="CASCADE"), index=True
    )
    inicio: Mapped[datetime] = mapped_column(FECHA)
    fin: Mapped[datetime] = mapped_column(FECHA)
    motivo: Mapped[str] = mapped_column(String(200), server_default="")


class Reserva(Base):
    __tablename__ = "reservas"
    __table_args__ = (
        CheckConstraint("fin > inicio", name="fechas"),
        CheckConstraint("precio_total >= 0", name="precio"),
        CheckConstraint(en_lista("estado", EstadoReserva), name="estado"),
        # Una reserva presencial puede no tener cuenta, pero sí un nombre
        CheckConstraint("cliente_id IS NOT NULL OR nombre_contacto IS NOT NULL", name="titular"),
        CheckConstraint("estado <> 'pendiente_pago' OR vence_en IS NOT NULL", name="vencimiento"),
        # El rango [) permite que una reserva empiece justo cuando termina otra
        ExcludeConstraint(
            ("espacio_id", "="),
            (text("tstzrange(inicio, fin, '[)')"), "&&"),
            name="ex_reservas_sin_cruces",
            using="gist",
            where=text(en_lista("estado", ESTADOS_ACTIVOS)),
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    espacio_id: Mapped[int] = mapped_column(ForeignKey("espacios.id"), index=True)
    cliente_id: Mapped[int | None] = mapped_column(ForeignKey("usuarios.id"), index=True)
    nombre_contacto: Mapped[str | None] = mapped_column(String(120))
    presencial: Mapped[bool] = mapped_column(server_default=text("false"))
    inicio: Mapped[datetime] = mapped_column(FECHA)
    fin: Mapped[datetime] = mapped_column(FECHA)
    estado: Mapped[str] = mapped_column(String(20), server_default=EstadoReserva.PENDIENTE_PAGO)
    # Se copia al reservar para que un cambio de tarifa no altere reservas anteriores
    precio_total: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    vence_en: Mapped[datetime | None] = mapped_column(FECHA)
    creado_en: Mapped[datetime] = mapped_column(FECHA, server_default=func.now())
    motivo_rechazo: Mapped[str | None] = mapped_column(String(200))
    cancelada_por: Mapped[str | None] = mapped_column(String(10))
    cancelada_en: Mapped[datetime | None] = mapped_column(FECHA)
    # Lo que el dueño debe devolver. El dinero se mueve fuera de la aplicación
    monto_reembolso: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    reprogramaciones: Mapped[int] = mapped_column(server_default=text("0"))


class Comprobante(Base):
    __tablename__ = "comprobantes"
    __table_args__ = (CheckConstraint("metodo IN ('yape', 'transferencia')", name="metodo"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    reserva_id: Mapped[int] = mapped_column(ForeignKey("reservas.id"), unique=True)
    metodo: Mapped[str] = mapped_column(String(20))
    numero_operacion: Mapped[str] = mapped_column(String(30))
    archivo: Mapped[str] = mapped_column(String(300))
    creado_en: Mapped[datetime] = mapped_column(FECHA, server_default=func.now())


class Calificacion(Base):
    __tablename__ = "calificaciones"
    __table_args__ = (CheckConstraint("puntuacion BETWEEN 1 AND 5", name="puntuacion"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    # Única: una sola calificación por reserva
    reserva_id: Mapped[int] = mapped_column(ForeignKey("reservas.id"), unique=True)
    puntuacion: Mapped[int]
    comentario: Mapped[str] = mapped_column(String(500), server_default="")
    creado_en: Mapped[datetime] = mapped_column(FECHA, server_default=func.now())


class Reclamo(Base):
    __tablename__ = "reclamos"

    id: Mapped[int] = mapped_column(primary_key=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id"), index=True)
    reserva_id: Mapped[int | None] = mapped_column(ForeignKey("reservas.id"), index=True)
    asunto: Mapped[str] = mapped_column(String(120))
    mensaje: Mapped[str] = mapped_column(Text)
    # Sin respuesta significa que sigue abierto
    respuesta: Mapped[str | None] = mapped_column(Text)
    resuelto_en: Mapped[datetime | None] = mapped_column(FECHA)
    creado_en: Mapped[datetime] = mapped_column(FECHA, server_default=func.now())


class Recordatorio(Base):
    __tablename__ = "recordatorios"
    # Con el inicio en la clave, una reserva reprogramada se vuelve a recordar
    __table_args__ = (UniqueConstraint("reserva_id", "tipo", "inicio"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    reserva_id: Mapped[int] = mapped_column(ForeignKey("reservas.id", ondelete="CASCADE"))
    tipo: Mapped[str] = mapped_column(String(20))
    inicio: Mapped[datetime] = mapped_column(FECHA)
    enviado_en: Mapped[datetime] = mapped_column(FECHA, server_default=func.now())
