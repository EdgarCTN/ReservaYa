from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.dependencias import SesionBD
from app.esquemas import CategoriaDatos, CategoriaPublica
from app.modelos import Categoria
from app.permisos import Admin

router = APIRouter(prefix="/categorias", tags=["categorías"])


def guardar_categoria(bd: SesionBD, categoria: Categoria, datos: CategoriaDatos) -> Categoria:
    for campo, valor in datos.model_dump(exclude_none=True).items():
        setattr(categoria, campo, valor)
    bd.add(categoria)
    try:
        bd.commit()
    except IntegrityError:
        bd.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "El nombre o el slug ya existe") from None
    return categoria


@router.get("", response_model=list[CategoriaPublica])
def listar(bd: SesionBD):
    return bd.scalars(select(Categoria).where(Categoria.activa).order_by(Categoria.nombre)).all()


@router.post("", response_model=CategoriaPublica, status_code=status.HTTP_201_CREATED)
def crear(datos: CategoriaDatos, bd: SesionBD, _: Admin):
    return guardar_categoria(bd, Categoria(), datos)


@router.put("/{categoria_id}", response_model=CategoriaPublica)
def actualizar(categoria_id: int, datos: CategoriaDatos, bd: SesionBD, _: Admin):
    categoria = bd.get(Categoria, categoria_id)
    if not categoria:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Categoría no encontrada")
    return guardar_categoria(bd, categoria, datos)
