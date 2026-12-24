from typing import Annotated

from fastapi import Cookie, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db import obtener_sesion
from app.modelos import Rol, Usuario
from app.seguridad import leer_token_sesion

COOKIE_SESION = "sesion"
SesionBD = Annotated[Session, Depends(obtener_sesion)]


def usuario_actual(
    bd: SesionBD, token: Annotated[str | None, Cookie(alias=COOKIE_SESION)] = None
) -> Usuario:
    datos = leer_token_sesion(token) if token else None
    usuario = bd.get(Usuario, datos[0]) if datos else None
    if not usuario or not usuario.activo or usuario.version_sesion != datos[1]:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Inicia sesión para continuar")
    return usuario


UsuarioActual = Annotated[Usuario, Depends(usuario_actual)]


def usuario_opcional(
    bd: SesionBD, token: Annotated[str | None, Cookie(alias=COOKIE_SESION)] = None
) -> Usuario | None:
    """Para rutas públicas que muestran algo más a quien tiene permiso."""
    try:
        return usuario_actual(bd, token)
    except HTTPException:
        return None


def requiere_rol(*roles: Rol):
    def comprobar(usuario: UsuarioActual) -> Usuario:
        if usuario.rol not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "No tienes permiso para esta acción")
        return usuario

    return comprobar
