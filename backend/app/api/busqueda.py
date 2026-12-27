from datetime import date
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select

from app.almacen import url_publica
from app.dependencias import SesionBD
from app.esquemas import Disponibilidad, HoraLibre, PaginaResultados, Resultado
from app.modelos import Categoria, Espacio, Foto
from app.permisos import no_encontrado
from app.reservas import consulta_visibles, horas_libres

router = APIRouter(tags=["búsqueda"])
POR_PAGINA = 12


@router.get("/distritos", response_model=list[str])
def distritos(bd: SesionBD):
    visibles = consulta_visibles().with_only_columns(Espacio.distrito)
    return bd.scalars(visibles.distinct().order_by(Espacio.distrito)).all()


@router.get("/espacios", response_model=PaginaResultados)
def buscar(
    bd: SesionBD,
    categoria: str | None = None,
    distrito: str | None = None,
    fecha: date | None = None,
    hora: Annotated[int | None, Query(ge=0, le=23)] = None,
    duracion: Annotated[int, Query(ge=1, le=12)] = 1,
    capacidad: Annotated[int | None, Query(ge=1)] = None,
    precio_max: Annotated[Decimal | None, Query(gt=0)] = None,
    pagina: Annotated[int, Query(ge=1)] = 1,
):
    if hora is not None and fecha is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Elige también la fecha")

    consulta = consulta_visibles().order_by(Espacio.nombre, Espacio.id)
    if categoria:
        consulta = consulta.join(Categoria, Categoria.id == Espacio.categoria_id)
        consulta = consulta.where(Categoria.slug == categoria)
    if distrito:
        consulta = consulta.where(func.lower(Espacio.distrito) == distrito.strip().lower())
    if capacidad:
        consulta = consulta.where(Espacio.capacidad >= capacidad)
    espacios = bd.scalars(consulta).all()

    # La disponibilidad y el precio se filtran aquí para no repetir las reglas en SQL.
    # Alcanza para cientos de espacios; con miles habría que moverlo a la consulta
    libres = horas_libres(bd, espacios, fecha) if fecha else {}
    encontrados = []
    for espacio in espacios:
        total, precio_hora = None, espacio.precio_hora
        if fecha and hora is not None:
            del_dia = libres[espacio.id]
            pedidas = range(hora, hora + duracion)
            if not all(h in del_dia for h in pedidas):
                continue
            total = sum(del_dia[h] for h in pedidas)
            precio_hora = total / duracion
        elif fecha:
            if not libres[espacio.id]:
                continue
            precio_hora = min(libres[espacio.id].values())
        if precio_max and precio_hora > precio_max:
            continue
        encontrados.append((espacio, total))

    en_pagina = encontrados[(pagina - 1) * POR_PAGINA : pagina * POR_PAGINA]
    fotos = {}
    for foto in bd.scalars(
        select(Foto)
        .where(Foto.espacio_id.in_([e.id for e, _ in en_pagina]))
        .order_by(Foto.orden, Foto.id)
    ):
        fotos.setdefault(foto.espacio_id, url_publica(foto.ruta))

    resultados = []
    for espacio, total in en_pagina:
        resultado = Resultado.model_validate(espacio)
        resultado.foto, resultado.precio_total = fotos.get(espacio.id), total
        resultados.append(resultado)
    return PaginaResultados(total=len(encontrados), por_pagina=POR_PAGINA, resultados=resultados)


@router.get("/espacios/{espacio_id}/disponibilidad", response_model=Disponibilidad)
def disponibilidad(espacio_id: int, fecha: date, bd: SesionBD):
    espacio = bd.scalar(consulta_visibles().where(Espacio.id == espacio_id))
    if not espacio:
        raise no_encontrado()
    libres = horas_libres(bd, [espacio], fecha)[espacio.id]
    return Disponibilidad(
        fecha=fecha, horas=[HoraLibre(hora=h, precio=p) for h, p in libres.items()]
    )
