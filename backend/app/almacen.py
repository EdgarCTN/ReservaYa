"""Dónde se guardan las fotos. Las rutas de la API no saben cuál se está usando."""

import logging
import uuid
from io import BytesIO
from pathlib import Path
from urllib.request import urlopen

from fastapi import HTTPException, status
from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import obtener_ajustes

registro = logging.getLogger("uvicorn.error")

MAX_BYTES = 5 * 1024 * 1024
MAX_PIXELES = 40_000_000
NOMBRE_VALIDO = r"^[0-9a-f]{32}\.webp$"


def preparar_imagen(contenido: bytes) -> bytes:
    """Valida y vuelve a generar la imagen.

    Así no se publica un archivo disfrazado y se pierden los datos EXIF, que
    pueden incluir la ubicación donde se tomó la foto.
    """
    if len(contenido) > MAX_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "La foto supera los 5 MB")
    error = HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "La foto debe ser JPG, PNG o WebP")
    try:
        imagen = Image.open(BytesIO(contenido), formats=["JPEG", "PNG", "WEBP"])
        # Una imagen pequeña en disco puede ocupar muchísima memoria al abrirse
        if imagen.width * imagen.height > MAX_PIXELES:
            raise error
        imagen = ImageOps.exif_transpose(imagen).convert("RGB")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise error from None
    imagen.thumbnail((1920, 1920))
    salida = BytesIO()
    imagen.save(salida, "WEBP", quality=82)
    return salida.getvalue()


def usa_cloudinary() -> bool:
    return bool(obtener_ajustes().cloudinary_url)


def carpeta_local() -> Path:
    return Path(obtener_ajustes().carpeta_archivos)


def guardar(contenido: bytes) -> str:
    """Guarda la imagen ya preparada y devuelve la clave que va en la base."""
    if usa_cloudinary():
        # Se importa aquí porque el SDK lee CLOUDINARY_URL al cargarse
        import cloudinary.uploader

        clave = f"reservaya/{uuid.uuid4().hex}"
        cloudinary.uploader.upload(contenido, public_id=clave, resource_type="image")
        return clave

    if obtener_ajustes().entorno != "desarrollo":
        # El disco de Render se borra, mejor fallar que perder fotos sin avisar
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Falta configurar las fotos")
    clave = f"{uuid.uuid4().hex}.webp"
    carpeta_local().mkdir(parents=True, exist_ok=True)
    (carpeta_local() / clave).write_bytes(contenido)
    return clave


def borrar(clave: str) -> None:
    # Si falla, queda un archivo huérfano. No es motivo para que falle la petición
    try:
        if clave.startswith("reservaya/"):
            import cloudinary.uploader

            cloudinary.uploader.destroy(clave)
        else:
            (carpeta_local() / clave).unlink(missing_ok=True)
    except Exception:
        registro.exception("No se pudo borrar la foto %s", clave)


def url_publica(clave: str) -> str:
    if clave.startswith("reservaya/"):
        from cloudinary.utils import cloudinary_url

        return cloudinary_url(clave, secure=True)[0]
    return f"/api/archivos/{clave}"


def guardar_privado(contenido: bytes) -> str:
    """Comprobantes: nunca tienen dirección pública, solo se leen a través de la API."""
    if usa_cloudinary():
        import cloudinary.uploader

        clave = f"comprobantes/{uuid.uuid4().hex}"
        cloudinary.uploader.upload(
            contenido, public_id=clave, resource_type="image", type="authenticated"
        )
        return clave
    if obtener_ajustes().entorno != "desarrollo":
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Falta configurar las fotos")
    # Subcarpeta que la ruta pública de fotos no puede alcanzar
    carpeta = carpeta_local() / "privado"
    carpeta.mkdir(parents=True, exist_ok=True)
    clave = f"{uuid.uuid4().hex}.webp"
    (carpeta / clave).write_bytes(contenido)
    return clave


def leer_privado(clave: str) -> bytes:
    if clave.startswith("comprobantes/"):
        from cloudinary.utils import cloudinary_url

        url = cloudinary_url(clave, type="authenticated", sign_url=True, secure=True)[0]
        with urlopen(url, timeout=10) as respuesta:
            return respuesta.read()
    return (carpeta_local() / "privado" / clave).read_bytes()


def borrar_privado(clave: str) -> None:
    try:
        if clave.startswith("comprobantes/"):
            import cloudinary.uploader

            cloudinary.uploader.destroy(clave, type="authenticated")
        else:
            (carpeta_local() / "privado" / clave).unlink(missing_ok=True)
    except Exception:
        registro.exception("No se pudo borrar el comprobante %s", clave)
