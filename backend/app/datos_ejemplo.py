"""Carga datos ficticios para desarrollo: python -m app.datos_ejemplo"""

from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.config import obtener_ajustes
from app.db import crear_motor
from app.modelos import (
    Bloqueo,
    Categoria,
    Espacio,
    EstadoEspacio,
    EstadoReserva,
    FranjaPrecio,
    Horario,
    Reserva,
    Rol,
    Usuario,
)
from app.seguridad import crear_hash

LIMA = ZoneInfo("America/Lima")
# No es un hash válido, así que nadie puede entrar
SIN_CLAVE = "sin-clave"


def opciones(*valores):
    return {"tipo": "texto", "opciones": list(valores), "obligatorio": True}


BOOLEANO = {"tipo": "booleano", "obligatorio": False}

# nombre, slug, esquema, espacio, distrito, capacidad, precio, atributos
EJEMPLOS = [
    ("Cancha deportiva", "cancha", {"superficie": opciones("grass sintético", "losa"),
     "techada": BOOLEANO}, "Cancha Los Álamos", "Surco", 14, 90,
     {"superficie": "grass sintético", "techada": False}),
    ("Sala de reuniones", "sala-reuniones", {"proyector": BOOLEANO},
     "Sala Mirador", "Miraflores", 10, 45, {"proyector": True}),
    ("Estudio de foto o ensayo", "estudio", {"uso": opciones("foto", "ensayo")},
     "Estudio Claraboya", "Barranco", 6, 60, {"uso": "foto"}),
    ("Local para eventos", "local-eventos", {"area_libre": BOOLEANO},
     "Terraza La Huerta", "La Molina", 80, 250, {"area_libre": True}),
]  # fmt: skip


def cargar(sesion: Session) -> bool:
    """Devuelve False si los datos ya estaban, para poder ejecutarlo varias veces."""
    if sesion.scalar(select(Usuario).where(Usuario.correo == "admin@ejemplo.test")):
        return False

    def usuario(nombre: str, correo: str, rol: Rol) -> Usuario:
        nuevo = Usuario(
            nombre=nombre,
            correo=correo,
            clave_hash=SIN_CLAVE,
            rol=rol,
            dueno_aprobado=rol == Rol.DUENO,
        )
        sesion.add(nuevo)
        return nuevo

    usuario("Admin de prueba", "admin@ejemplo.test", Rol.ADMIN)
    dueno = usuario("Dueña de prueba", "duena@ejemplo.test", Rol.DUENO)
    cliente = usuario("Cliente de prueba", "cliente@ejemplo.test", Rol.CLIENTE)
    sesion.flush()

    espacios = []
    for categoria, slug, esquema, nombre, distrito, capacidad, precio, atributos in EJEMPLOS:
        cat = Categoria(nombre=categoria, slug=slug, esquema_atributos=esquema)
        sesion.add(cat)
        sesion.flush()
        espacio = Espacio(
            dueno_id=dueno.id,
            categoria_id=cat.id,
            nombre=nombre,
            descripcion="Espacio ficticio para probar la aplicación.",
            distrito=distrito,
            direccion="Av. de Ejemplo 123",
            capacidad=capacidad,
            precio_hora=precio,
            atributos=atributos,
            servicios=["baños", "wifi"],
            normas="Llegar 10 minutos antes.",
            estado=EstadoEspacio.APROBADO,
        )
        sesion.add(espacio)
        sesion.flush()
        espacios.append(espacio)
        for dia in range(7):
            sesion.add(Horario(espacio_id=espacio.id, dia_semana=dia, hora_inicio=8, hora_fin=23))
        for dia in (5, 6):
            sesion.add(
                FranjaPrecio(
                    espacio_id=espacio.id,
                    dia_semana=dia,
                    hora_inicio=8,
                    hora_fin=23,
                    precio_hora=precio * 1.25,
                )
            )

    manana = datetime.now(LIMA).date() + timedelta(days=1)

    def a_las(hora: int) -> datetime:
        return datetime.combine(manana, time(hora), LIMA)

    sesion.add(
        Reserva(
            espacio_id=espacios[0].id,
            cliente_id=cliente.id,
            inicio=a_las(19),
            fin=a_las(21),
            estado=EstadoReserva.CONFIRMADA,
            # Si mañana cae en fin de semana, se cobra la tarifa de esa franja
            precio_total=2 * 90 * (1.25 if manana.weekday() >= 5 else 1),
        )
    )
    sesion.add(
        Bloqueo(espacio_id=espacios[1].id, inicio=a_las(9), fin=a_las(12), motivo="Mantenimiento")
    )
    sesion.commit()
    return True


def poner_clave(sesion: Session, clave: str) -> int:
    """Da clave a las cuentas de ejemplo que todavía no tienen una."""
    resultado = sesion.execute(
        update(Usuario)
        .where(Usuario.clave_hash == SIN_CLAVE, Usuario.correo.endswith("@ejemplo.test"))
        .values(clave_hash=crear_hash(clave))
    )
    sesion.commit()
    return resultado.rowcount


def poner_datos_pago(sesion: Session) -> None:
    sesion.execute(
        update(Usuario)
        .where(Usuario.correo == "duena@ejemplo.test", Usuario.datos_pago == "")
        .values(datos_pago="Yape 900 000 000 (número ficticio)")
    )
    sesion.commit()


def main() -> None:
    ajustes = obtener_ajustes()
    if ajustes.entorno != "desarrollo":
        raise SystemExit("Los datos de ejemplo solo se cargan en desarrollo.")
    with Session(crear_motor(ajustes.url_bd)) as sesion:
        print("Datos de ejemplo cargados." if cargar(sesion) else "Los datos ya estaban.")
        poner_datos_pago(sesion)
        if len(ajustes.clave_ejemplo) >= 8:
            print(f"Cuentas con clave nueva: {poner_clave(sesion, ajustes.clave_ejemplo)}")
        else:
            print("Sin CLAVE_EJEMPLO de 8 caracteres o más: las cuentas no podrán entrar.")


if __name__ == "__main__":
    main()
