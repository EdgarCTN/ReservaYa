"""Crea un administrador: python -m app.crear_admin

Pide los datos por teclado, así la clave no queda en el historial de la terminal.
"""

from getpass import getpass

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import obtener_ajustes
from app.db import crear_motor
from app.esquemas import Registro
from app.modelos import Rol, Usuario
from app.seguridad import crear_hash


def crear_admin(sesion: Session, nombre: str, correo: str, clave: str) -> Usuario:
    datos = Registro(nombre=nombre, correo=correo, clave=clave)
    if len(datos.clave) < 12:
        raise ValueError("La clave del administrador necesita 12 caracteres o más")
    correo = datos.correo.lower()
    # No se convierte una cuenta existente: podría ser de otra persona
    if sesion.scalar(select(Usuario.id).where(Usuario.correo == correo)):
        raise ValueError("Ya hay una cuenta con ese correo")
    admin = Usuario(
        nombre=datos.nombre, correo=correo, clave_hash=crear_hash(datos.clave), rol=Rol.ADMIN
    )
    sesion.add(admin)
    sesion.commit()
    return admin


def main() -> None:
    nombre = input("Nombre: ")
    correo = input("Correo: ")
    clave = getpass("Clave (12 o más, no se ve al escribir): ")
    if clave != getpass("Repite la clave: "):
        raise SystemExit("Las claves no coinciden.")
    with Session(crear_motor(obtener_ajustes().url_bd)) as sesion:
        try:
            admin = crear_admin(sesion, nombre, correo, clave)
        except ValidationError:
            raise SystemExit("Revisa el nombre y el correo.") from None
        except ValueError as error:
            raise SystemExit(str(error)) from None
        # Dentro del bloque: al cerrar la sesión el objeto ya no se puede leer
        print(f"Administrador creado: {admin.correo}")


if __name__ == "__main__":
    main()
