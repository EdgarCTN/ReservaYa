from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.api.reservas import Cliente, propia
from app.dependencias import SesionBD
from app.esquemas import CalificacionDatos, Opinion, Opiniones, ReservaPublica
from app.gestion import se_puede_calificar, vista
from app.modelos import Calificacion, Espacio, Reserva, Usuario
from app.permisos import no_encontrado
from app.reservas import consulta_visibles

router = APIRouter(tags=["calificaciones"])


@router.post(
    "/reservas/{reserva_id}/calificacion",
    response_model=ReservaPublica,
    status_code=status.HTTP_201_CREATED,
)
def calificar(reserva_id: int, datos: CalificacionDatos, bd: SesionBD, cliente: Cliente):
    reserva = propia(bd, reserva_id, cliente)
    if not se_puede_calificar(reserva, datetime.now(UTC)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Solo calificas reservas ya usadas")
    bd.add(Calificacion(reserva_id=reserva_id, **datos.model_dump()))
    try:
        bd.commit()
    except IntegrityError:
        bd.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya calificaste esta reserva") from None
    return vista(bd, reserva)


@router.get("/espacios/{espacio_id}/calificaciones", response_model=Opiniones)
def opiniones(espacio_id: int, bd: SesionBD):
    if not bd.scalar(consulta_visibles().where(Espacio.id == espacio_id)):
        raise no_encontrado()
    base = (
        select(Calificacion, Usuario.nombre)
        .join(Reserva, Reserva.id == Calificacion.reserva_id)
        .join(Usuario, Usuario.id == Reserva.cliente_id)
        .where(Reserva.espacio_id == espacio_id)
    )
    promedio, total = bd.execute(
        base.with_only_columns(func.avg(Calificacion.puntuacion), func.count(Calificacion.id))
    ).one()
    ultimas = bd.execute(base.order_by(Calificacion.creado_en.desc()).limit(20))
    return Opiniones(
        promedio=round(float(promedio), 1) if total else None,
        total=total,
        opiniones=[
            # Solo el primer nombre: la página es pública
            Opinion(
                autor=nombre.split()[0],
                puntuacion=c.puntuacion,
                comentario=c.comentario,
                creado_en=c.creado_en,
            )
            for c, nombre in ultimas
        ],
    )
