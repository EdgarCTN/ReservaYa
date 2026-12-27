from typing import Annotated

from fastapi import APIRouter, Body, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.almacen import url_publica
from app.atributos import error_de_atributos
from app.dependencias import SesionBD, usuario_opcional
from app.esquemas import EspacioDatos, EspacioDetalle, EspacioResumen, Franja, FotoPublica, Tramo
from app.modelos import (
    Categoria,
    Espacio,
    EstadoEspacio,
    Foto,
    FranjaPrecio,
    Horario,
    Rol,
    Usuario,
)
from app.permisos import Dueno, espacio_propio, no_encontrado
from app.reservas import consulta_visibles

router = APIRouter(tags=["espacios"])

# Ningún horario real necesita más de una fila por cada hora de la semana
Tramos = Annotated[list[Tramo], Body(max_length=7 * 24)]
Franjas = Annotated[list[Franja], Body(max_length=7 * 24)]


def detalle(bd: Session, espacio: Espacio) -> EspacioDetalle:
    def del_espacio(modelo, *orden):
        return bd.scalars(
            select(modelo).where(modelo.espacio_id == espacio.id).order_by(*orden)
        ).all()

    respuesta = EspacioDetalle.model_validate(espacio)
    respuesta.fotos = [
        FotoPublica(id=f.id, url=url_publica(f.ruta))
        for f in del_espacio(Foto, Foto.orden, Foto.id)
    ]
    respuesta.horarios = [
        Tramo.model_validate(t)
        for t in del_espacio(Horario, Horario.dia_semana, Horario.hora_inicio)
    ]
    respuesta.franjas = [
        Franja.model_validate(t)
        for t in del_espacio(FranjaPrecio, FranjaPrecio.dia_semana, FranjaPrecio.hora_inicio)
    ]
    return respuesta


def validar_categoria(bd: Session, datos: EspacioDatos) -> None:
    categoria = bd.get(Categoria, datos.categoria_id)
    if not categoria or not categoria.activa:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "La categoría no existe")
    if error := error_de_atributos(categoria.esquema_atributos, datos.atributos):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, error)


@router.get("/mis-espacios", response_model=list[EspacioResumen])
def mis_espacios(bd: SesionBD, dueno: Dueno):
    consulta = select(Espacio).where(Espacio.dueno_id == dueno.id).order_by(Espacio.id)
    return bd.scalars(consulta).all()


@router.post("/espacios", response_model=EspacioDetalle, status_code=status.HTTP_201_CREATED)
def publicar(datos: EspacioDatos, bd: SesionBD, dueno: Dueno):
    if not dueno.dueno_aprobado:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Tu cuenta de dueño aún no está aprobada")
    validar_categoria(bd, datos)
    # El estado no viene en los datos: todo espacio nuevo queda pendiente
    espacio = Espacio(dueno_id=dueno.id, **datos.model_dump())
    bd.add(espacio)
    bd.commit()
    return detalle(bd, espacio)


@router.get("/espacios/{espacio_id}", response_model=EspacioDetalle)
def ver(
    espacio_id: int,
    bd: SesionBD,
    usuario: Annotated[Usuario | None, Depends(usuario_opcional)],
):
    espacio = bd.get(Espacio, espacio_id)
    tiene_permiso = (
        usuario and espacio and (usuario.rol == Rol.ADMIN or usuario.id == espacio.dueno_id)
    )
    # Para el resto valen las mismas reglas que en la búsqueda
    if not tiene_permiso and not bd.scalar(consulta_visibles().where(Espacio.id == espacio_id)):
        raise no_encontrado()
    return detalle(bd, espacio)


@router.put("/espacios/{espacio_id}", response_model=EspacioDetalle)
def actualizar(espacio_id: int, datos: EspacioDatos, bd: SesionBD, dueno: Dueno):
    espacio = espacio_propio(bd, espacio_id, dueno)
    validar_categoria(bd, datos)
    for campo, valor in datos.model_dump().items():
        setattr(espacio, campo, valor)
    # Un rechazado que se corrige vuelve a la cola de revisión
    if espacio.estado == EstadoEspacio.RECHAZADO:
        espacio.estado = EstadoEspacio.PENDIENTE
    bd.commit()
    return detalle(bd, espacio)


def reemplazar_tramos(bd: Session, modelo, espacio: Espacio, tramos: list) -> EspacioDetalle:
    bd.execute(delete(modelo).where(modelo.espacio_id == espacio.id))
    bd.add_all(modelo(espacio_id=espacio.id, **t.model_dump()) for t in tramos)
    try:
        bd.commit()
    except IntegrityError:
        # Los cruces los detecta la restricción de la base
        bd.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Hay horas que se cruzan") from None
    return detalle(bd, espacio)


@router.put("/espacios/{espacio_id}/horarios", response_model=EspacioDetalle)
def definir_horarios(espacio_id: int, tramos: Tramos, bd: SesionBD, dueno: Dueno):
    espacio = espacio_propio(bd, espacio_id, dueno, bloquear=True)
    return reemplazar_tramos(bd, Horario, espacio, tramos)


@router.put("/espacios/{espacio_id}/franjas", response_model=EspacioDetalle)
def definir_franjas(espacio_id: int, franjas: Franjas, bd: SesionBD, dueno: Dueno):
    espacio = espacio_propio(bd, espacio_id, dueno, bloquear=True)
    return reemplazar_tramos(bd, FranjaPrecio, espacio, franjas)
