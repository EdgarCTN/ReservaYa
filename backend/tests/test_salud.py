from fastapi.testclient import TestClient

from app.main import app

cliente = TestClient(app)


def test_salud_responde_ok():
    respuesta = cliente.get("/api/salud")

    assert respuesta.status_code == 200
    assert respuesta.json() == {"estado": "ok", "servicio": "ReservaYa"}


def test_cors_no_acepta_origenes_desconocidos():
    respuesta = cliente.get("/api/salud", headers={"Origin": "http://otro-sitio.test"})

    assert "access-control-allow-origin" not in respuesta.headers
