from datetime import datetime, timedelta

import httpx2
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app import correo, trabajos
from app.datos_ejemplo import cargar
from app.db import obtener_sesion
from app.main import app
from app.modelos import Espacio, Usuario
from app.reservas import LIMA
from app.seguridad import crear_token_sesion


@pytest.fixture
def brevo(monkeypatch):
    """Finge la API de Brevo y guarda lo que se le manda."""
    ajustes = correo.obtener_ajustes()
    monkeypatch.setattr(ajustes, "brevo_api_key", "clave-falsa")
    monkeypatch.setattr(ajustes, "correo_remitente", "avisos@example.com")
    llamadas, respuesta = [], {"estado": 201}

    def post(url, **datos):
        llamadas.append(datos)
        return httpx2.Response(respuesta["estado"])

    monkeypatch.setattr(correo.httpx2, "post", post)
    return llamadas, respuesta


def test_envia_por_brevo_y_omite_las_cuentas_de_ejemplo(brevo):
    llamadas, _ = brevo
    correo.enviar("ana@example.com", "Hola", "Texto")
    correo.enviar("cliente@ejemplo.test", "Hola", "Texto")

    assert [c["json"]["to"] for c in llamadas] == [[{"email": "ana@example.com"}]]


@pytest.mark.parametrize("estado", [429, 503])
def test_los_fallos_temporales_se_pueden_reintentar(brevo, estado):
    brevo[1]["estado"] = estado

    with pytest.raises(correo.ErrorTemporal):
        correo.enviar("ana@example.com", "Hola", "Texto")
    assert correo.ErrorTemporal in trabajos.tarea_correo.autoretry_for


def test_si_la_cola_falla_se_envia_directo(monkeypatch, brevo):
    monkeypatch.setattr(correo.obtener_ajustes(), "redis_url", "redis://no-existe:6379/0")

    def caida(*_, **__):
        raise ConnectionError

    monkeypatch.setattr(trabajos.tarea_correo, "apply_async", caida)
    correo.despachar("ana@example.com", "Hola", "Texto")

    assert len(brevo[0]) == 1


def test_cada_cambio_de_la_reserva_avisa_a_quien_toca(monkeypatch, sesion):
    enviados = []
    monkeypatch.setattr(correo, "despachar", lambda *datos: enviados.append(datos))
    cargar(sesion)
    app.dependency_overrides[obtener_sesion] = lambda: sesion

    def como(nombre):
        consulta = select(Usuario).where(Usuario.correo == f"{nombre}@ejemplo.test")
        cliente = TestClient(app)
        cliente.cookies.set("sesion", crear_token_sesion(sesion.scalar(consulta).id, 0))
        return cliente

    cancha = sesion.scalar(select(Espacio).where(Espacio.nombre == "Cancha Los Álamos"))
    fecha = datetime.now(LIMA).date() + timedelta(days=10)
    pedido = {"espacio_id": cancha.id, "fecha": str(fecha), "hora_inicio": 10, "hora_fin": 11}
    try:
        creada = como("cliente").post("/api/reservas", json=pedido).json()
        # Cancelar sin haber pagado no molesta al dueño
        como("cliente").post(f"/api/reservas/{creada['id']}/cancelar")
        otra = como("cliente").post("/api/reservas", json=pedido).json()
        como("duena").post(f"/api/dueno/reservas/{otra['id']}/cancelar")
    finally:
        app.dependency_overrides.clear()

    assert [(d, a) for d, a, _ in enviados] == [
        ("cliente@ejemplo.test", "Falta tu pago"),
        ("cliente@ejemplo.test", "Falta tu pago"),
        ("cliente@ejemplo.test", "El dueño canceló tu reserva"),
    ]
    assert "de 10:00 a 11:00" in enviados[0][2]
