from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func, select

from app import almacen
from app.dependencias import SesionBD
from app.esquemas import FotoPublica
from app.modelos import Foto
from app.permisos import Dueno, espacio_propio

router = APIRouter(tags=["fotos"])
MAX_FOTOS = 8


@router.post(
    "/espacios/{espacio_id}/fotos",
    response_model=FotoPublica,
    status_code=status.HTTP_201_CREATED,
)
def subir(espacio_id: int, archivo: UploadFile, bd: SesionBD, dueno: Dueno):
    # Se lee un byte de más solo para saber si se pasó del límite
    contenido = almacen.preparar_imagen(archivo.file.read(almacen.MAX_BYTES + 1))
    espacio_propio(bd, espacio_id, dueno, bloquear=True)
    cantidad, ultimo = bd.execute(
        select(func.count(), func.max(Foto.orden)).where(Foto.espacio_id == espacio_id)
    ).one()
    if cantidad >= MAX_FOTOS:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Máximo {MAX_FOTOS} fotos por espacio")

    clave = almacen.guardar(contenido)
    foto = Foto(espacio_id=espacio_id, ruta=clave, orden=0 if ultimo is None else ultimo + 1)
    bd.add(foto)
    try:
        bd.commit()
    except Exception:
        almacen.borrar(clave)
        raise
    return FotoPublica(id=foto.id, url=almacen.url_publica(clave))


@router.delete("/espacios/{espacio_id}/fotos/{foto_id}", status_code=status.HTTP_204_NO_CONTENT)
def quitar(espacio_id: int, foto_id: int, bd: SesionBD, dueno: Dueno):
    espacio_propio(bd, espacio_id, dueno)
    foto = bd.get(Foto, foto_id)
    if not foto or foto.espacio_id != espacio_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Foto no encontrada")
    clave = foto.ruta
    bd.delete(foto)
    bd.commit()
    almacen.borrar(clave)


@router.get("/archivos/{nombre}")
def archivo_local(nombre: Annotated[str, Path(pattern=almacen.NOMBRE_VALIDO)]):
    # El patrón impide pedir rutas como ../.env
    ruta = almacen.carpeta_local() / nombre
    if not ruta.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Archivo no encontrado")
    return FileResponse(
        ruta, media_type="image/webp", headers={"X-Content-Type-Options": "nosniff"}
    )
