"""Qué correo recibe cada quien cuando cambia una reserva."""

from fastapi import BackgroundTasks
from sqlalchemy.orm import Session

from app import correo
from app.config import obtener_ajustes
from app.modelos import Espacio, Reserva, Usuario
from app.reservas import LIMA, MINUTOS_PARA_PAGAR

# evento: (quién lo recibe, asunto, texto, ruta donde verlo)
AVISOS = {
    "creada": (
        "cliente",
        "Falta tu pago",
        f"Sube tu comprobante en {MINUTOS_PARA_PAGAR} minutos o la reserva vencerá.",
        "/mis-reservas",
    ),
    "comprobante": (
        "dueno",
        "Tienes un comprobante por revisar",
        "Un cliente subió su comprobante.",
        "/reservas-recibidas",
    ),
    "confirmada": ("cliente", "Reserva confirmada", "Tu pago fue aprobado.", "/mis-reservas"),
    "rechazada": ("cliente", "Comprobante rechazado", "Motivo: {motivo}", "/mis-reservas"),
    "cancelada_por_dueno": (
        "cliente",
        "El dueño canceló tu reserva",
        "Monto a devolverte: S/ {reembolso}",
        "/mis-reservas",
    ),
    "cancelada_por_cliente": (
        "dueno",
        "Un cliente canceló su reserva",
        "Monto a devolver: S/ {reembolso}",
        "/reservas-recibidas",
    ),
    "recordatorio": ("cliente", "Tu reserva se acerca", "Te esperamos.", "/mis-reservas"),
    "revision_pendiente": (
        "dueno",
        "Sigue pendiente un comprobante",
        "El horario está ocupado hasta que lo apruebes o lo rechaces.",
        "/reservas-recibidas",
    ),
}


def avisar(bd: Session, fondo: BackgroundTasks, reserva_id: int, evento: str) -> None:
    """Se llama después del commit: nunca se avisa de algo que no se guardó."""
    reserva = bd.get(Reserva, reserva_id)
    if datos := mensaje(bd, reserva, evento):
        fondo.add_task(correo.despachar, *datos)


def mensaje(bd: Session, reserva: Reserva, evento: str) -> tuple[str, str, str] | None:
    """Destino, asunto y texto."""
    # Las presenciales no tienen cuenta a la que escribir
    if reserva.cliente_id is None:
        return None
    espacio = bd.get(Espacio, reserva.espacio_id)
    quien, asunto, detalle, ruta = AVISOS[evento]
    destino = bd.get(Usuario, espacio.dueno_id if quien == "dueno" else reserva.cliente_id)
    inicio, fin = reserva.inicio.astimezone(LIMA), reserva.fin.astimezone(LIMA)
    hora_fin = f"{fin:%H:%M}" if fin.hour else "24:00"
    detalle = detalle.format(motivo=reserva.motivo_rechazo, reembolso=reserva.monto_reembolso)
    texto = (
        f"{espacio.nombre}, {inicio:%d/%m/%Y} de {inicio:%H:%M} a {hora_fin}.\n"
        f"{detalle}\n\n{obtener_ajustes().url_frontend}{ruta}"
    )
    return destino.correo, asunto, texto
