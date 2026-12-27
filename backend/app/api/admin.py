from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import or_, select

from app.api.espacios import detalle
from app.dependencias import SesionBD, requiere_rol
from app.esquemas import (
    Activacion,
    Aprobacion,
    CategoriaPublica,
    EspacioDetalle,
    EspacioResumen,
    ReclamoAdmin,
    ReclamoPublico,
    Rechazo,
    Respuesta,
    UsuarioAdmin,
)
from app.limites import ip_de
from app.modelos import Categoria, Espacio, EstadoEspacio, Reclamo, Rol, Usuario
from app.permisos import no_encontrado, Admin

# El permiso va en el router: una ruta nueva no puede quedar abierta por olvido
router = APIRouter(
    prefix="/admin", tags=["administrador"], dependencies=[Depends(requiere_rol(Rol.ADMIN))]
)


def buscar_usuario(bd: SesionBD, usuario_id: int) -> Usuario:
    usuario = bd.get(Usuario, usuario_id)
    if not usuario:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Usuario no encontrado")
    return usuario


@router.get("/usuarios", response_model=list[UsuarioAdmin])
def usuarios(bd: SesionBD, q: str | None = None, rol: Rol | None = None, por_aprobar: bool = False):
    consulta = select(Usuario).order_by(Usuario.id.desc()).limit(200)
    if q:
        # autoescape evita que % o _ escritos por la persona actúen como comodines
        consulta = consulta.where(
            or_(
                Usuario.nombre.icontains(q, autoescape=True),
                Usuario.correo.icontains(q, autoescape=True),
            )
        )
    if rol:
        consulta = consulta.where(Usuario.rol == rol)
    if por_aprobar:
        consulta = consulta.where(Usuario.rol == Rol.DUENO, ~Usuario.dueno_aprobado)
    return bd.scalars(consulta).all()


@router.put("/usuarios/{usuario_id}/aprobacion", response_model=UsuarioAdmin)
def aprobar_dueno(usuario_id: int, datos: Aprobacion, bd: SesionBD):
    usuario = buscar_usuario(bd, usuario_id)
    if usuario.rol != Rol.DUENO:
        raise HTTPException(status.HTTP_409_CONFLICT, "Esa cuenta no es de dueño")
    usuario.dueno_aprobado = datos.aprobado
    bd.commit()
    return usuario


@router.put("/usuarios/{usuario_id}/activo", response_model=UsuarioAdmin)
def activar(usuario_id: int, datos: Activacion, bd: SesionBD, admin: Admin):
    if usuario_id == admin.id:
        raise HTTPException(status.HTTP_409_CONFLICT, "No puedes desactivar tu propia cuenta")
    usuario = buscar_usuario(bd, usuario_id)
    usuario.activo = datos.activo
    # Si luego se reactiva, las sesiones antiguas no deben revivir
    if not datos.activo:
        usuario.version_sesion += 1
    bd.commit()
    return usuario


@router.get("/categorias", response_model=list[CategoriaPublica])
def categorias(bd: SesionBD):
    return bd.scalars(select(Categoria).order_by(Categoria.nombre)).all()


@router.get("/espacios", response_model=list[EspacioResumen])
def espacios(bd: SesionBD, estado: EstadoEspacio | None = None):
    consulta = select(Espacio).order_by(Espacio.id.desc()).limit(200)
    if estado:
        consulta = consulta.where(Espacio.estado == estado)
    return bd.scalars(consulta).all()


def revisar_espacio(bd: SesionBD, espacio_id: int, estado: EstadoEspacio, motivo: str | None):
    espacio = bd.get(Espacio, espacio_id)
    if not espacio:
        raise no_encontrado()
    espacio.estado, espacio.motivo_rechazo = estado, motivo
    bd.commit()
    return detalle(bd, espacio)


@router.post("/espacios/{espacio_id}/aprobar", response_model=EspacioDetalle)
def aprobar_espacio(espacio_id: int, bd: SesionBD):
    return revisar_espacio(bd, espacio_id, EstadoEspacio.APROBADO, None)


@router.post("/espacios/{espacio_id}/rechazar", response_model=EspacioDetalle)
def rechazar_espacio(espacio_id: int, datos: Rechazo, bd: SesionBD):
    # También sirve para retirar un espacio ya publicado
    return revisar_espacio(bd, espacio_id, EstadoEspacio.RECHAZADO, datos.motivo)


@router.get("/reclamos", response_model=list[ReclamoAdmin])
def reclamos(bd: SesionBD, abiertos: bool = False):
    consulta = (
        select(Reclamo, Usuario)
        .join(Usuario, Usuario.id == Reclamo.usuario_id)
        .order_by(Reclamo.id.desc())
        .limit(200)
    )
    if abiertos:
        consulta = consulta.where(Reclamo.resuelto_en.is_(None))
    return [
        ReclamoAdmin(
            **ReclamoPublico.model_validate(r).model_dump(), usuario=u.nombre, correo=u.correo
        )
        for r, u in bd.execute(consulta)
    ]


@router.post("/reclamos/{reclamo_id}/resolver", response_model=ReclamoPublico)
def resolver(reclamo_id: int, datos: Respuesta, bd: SesionBD):
    reclamo = bd.get(Reclamo, reclamo_id)
    if not reclamo:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Reclamo no encontrado")
    reclamo.respuesta, reclamo.resuelto_en = datos.respuesta, datetime.now(UTC)
    bd.commit()
    return reclamo


@router.get("/conexion")
def conexion(peticion: Request):
    """Para ajustar PROXIES_DE_CONFIANZA: qué IP ve la API y por dónde llegó."""
    return {
        "ip_detectada": ip_de(peticion),
        "x_forwarded_for": peticion.headers.getlist("x-forwarded-for"),
    }
