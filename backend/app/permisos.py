from typing import Annotated

from fastapi import Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.dependencias import requiere_rol
from app.modelos import Espacio, Rol, Usuario

Dueno = Annotated[Usuario, Depends(requiere_rol(Rol.DUENO))]
Admin = Annotated[Usuario, Depends(requiere_rol(Rol.ADMIN))]

def no_encontrado() -> HTTPException:
    # Una excepción nueva cada vez: reutilizar el mismo objeto retiene memoria
    return HTTPException(status.HTTP_404_NOT_FOUND, "Espacio no encontrado")


def espacio_propio(bd: Session, espacio_id: int, dueno: Usuario, bloquear=False) -> Espacio:
    consulta = select(Espacio).where(Espacio.id == espacio_id, Espacio.dueno_id == dueno.id)
    if bloquear:
        # Pone en fila las operaciones simultáneas sobre el mismo espacio
        consulta = consulta.with_for_update()
    espacio = bd.scalar(consulta)
    if not espacio:
        # 404 y no 403, para no confirmar que el espacio de otra persona existe
        raise no_encontrado()
    return espacio
