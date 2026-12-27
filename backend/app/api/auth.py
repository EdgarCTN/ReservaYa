import secrets
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, BackgroundTasks, HTTPException, Request, Response, status
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError

from app.config import obtener_ajustes
from app.correo import enviar_recuperacion
from app.dependencias import COOKIE_SESION, SesionBD, UsuarioActual
from app.esquemas import (
    Credenciales,
    Mensaje,
    PedirRecuperacion,
    Registro,
    Restablecer,
    UsuarioPublico,
)
from app.limites import contar_login, contar_registro, permitir_recuperacion
from app.modelos import Rol, TokenRecuperacion, Usuario
from app.seguridad import (
    HASH_FALSO,
    crear_hash,
    crear_token_sesion,
    resumir_token,
    verificar_clave,
)

router = APIRouter(prefix="/auth", tags=["autenticación"])


def opciones_cookie() -> dict:
    # httponly evita que un script de la página lea el token.
    # samesite=lax evita que otro sitio la use en un POST
    return {
        "key": COOKIE_SESION,
        "httponly": True,
        "secure": obtener_ajustes().entorno != "desarrollo",
        "samesite": "lax",
        "path": "/api",
    }


def abrir_sesion(respuesta: Response, usuario: Usuario) -> None:
    respuesta.set_cookie(
        value=crear_token_sesion(usuario.id, usuario.version_sesion),
        max_age=obtener_ajustes().minutos_sesion * 60,
        **opciones_cookie(),
    )


@router.post("/registro", response_model=UsuarioPublico, status_code=status.HTTP_201_CREATED)
def registrar(datos: Registro, peticion: Request, respuesta: Response, bd: SesionBD):
    contar_registro(peticion)
    usuario = Usuario(
        nombre=datos.nombre,
        correo=datos.correo.lower(),
        clave_hash=crear_hash(datos.clave),
        # El dueño queda sin aprobar hasta que un administrador lo revise
        rol=Rol.DUENO if datos.quiere_publicar else Rol.CLIENTE,
    )
    bd.add(usuario)
    try:
        bd.commit()
    except IntegrityError:
        # La restricción única cubre también dos registros al mismo tiempo
        bd.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Ese correo ya está registrado") from None
    abrir_sesion(respuesta, usuario)
    return usuario


@router.post("/login", response_model=UsuarioPublico)
def entrar(datos: Credenciales, peticion: Request, respuesta: Response, bd: SesionBD):
    acerto = contar_login(peticion, datos.correo)
    usuario = bd.scalar(select(Usuario).where(Usuario.correo == datos.correo))
    correcta = verificar_clave(datos.clave, usuario.clave_hash if usuario else HASH_FALSO)
    if not (usuario and correcta and usuario.activo):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Correo o clave incorrectos")
    acerto()
    abrir_sesion(respuesta, usuario)
    return usuario


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def salir(respuesta: Response):
    respuesta.delete_cookie(**opciones_cookie())


@router.get("/yo", response_model=UsuarioPublico)
def yo(usuario: UsuarioActual):
    return usuario


@router.post("/recuperar", response_model=Mensaje, status_code=status.HTTP_202_ACCEPTED)
def recuperar(
    datos: PedirRecuperacion, peticion: Request, tareas: BackgroundTasks, bd: SesionBD
):
    permitido = permitir_recuperacion(peticion, datos.correo)
    ajustes = obtener_ajustes()
    usuario = bd.scalar(select(Usuario).where(Usuario.correo == datos.correo))
    if permitido and usuario and usuario.activo:
        token = secrets.token_urlsafe(32)
        bd.add(
            TokenRecuperacion(
                usuario_id=usuario.id,
                token_hash=resumir_token(token),
                expira_en=datetime.now(UTC) + timedelta(minutes=ajustes.minutos_recuperacion),
            )
        )
        bd.commit()
        # El token va después de # para que no quede en los registros del servidor web
        enlace = f"{ajustes.url_frontend}/restablecer#{token}"
        tareas.add_task(enviar_recuperacion, usuario.correo, enlace)
    # Misma respuesta exista o no la cuenta, para no revelar quién está registrado
    return Mensaje(mensaje="Si el correo está registrado, recibirás un enlace")


@router.post("/restablecer", response_model=Mensaje)
def restablecer(datos: Restablecer, bd: SesionBD):
    ahora = datetime.now(UTC)
    # Marcar y comprobar en una sola sentencia impide usar el mismo enlace dos veces
    usuario_id = bd.scalar(
        update(TokenRecuperacion)
        .where(
            TokenRecuperacion.token_hash == resumir_token(datos.token),
            TokenRecuperacion.usado_en.is_(None),
            TokenRecuperacion.expira_en > ahora,
        )
        .values(usado_en=ahora)
        .returning(TokenRecuperacion.usuario_id)
    )
    if usuario_id is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "El enlace no es válido o ya venció")

    usuario = bd.get(Usuario, usuario_id)
    usuario.clave_hash = crear_hash(datos.clave)
    usuario.version_sesion += 1
    # Los demás enlaces pendientes de esta cuenta tampoco deben servir
    bd.execute(
        update(TokenRecuperacion)
        .where(TokenRecuperacion.usuario_id == usuario_id, TokenRecuperacion.usado_en.is_(None))
        .values(usado_en=ahora)
    )
    bd.commit()
    return Mensaje(mensaje="Tu clave se cambió. Ya puedes iniciar sesión")
