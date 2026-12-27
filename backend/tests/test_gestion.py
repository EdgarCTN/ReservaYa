from datetime import UTC, datetime, timedelta
from decimal import Decimal
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import select

from app.config import obtener_ajustes
from app.datos_ejemplo import cargar, poner_datos_pago
from app.db import obtener_sesion
from app.gestion import reembolso_cliente
from app.main import app
from app.modelos import Espacio, EstadoReserva, Reserva, Usuario
from app.reservas import LIMA
from app.seguridad import crear_token_sesion

FECHA = datetime.now(LIMA).date() + timedelta(days=10)


@pytest.fixture
def cancha(sesion):
    cargar(sesion)
    poner_datos_pago(sesion)
    return sesion.scalar(select(Espacio).where(Espacio.nombre == "Cancha Los Álamos"))


@pytest.fixture
def entrar(sesion, cancha, tmp_path, monkeypatch):
    monkeypatch.setattr(obtener_ajustes(), "carpeta_archivos", str(tmp_path))
    monkeypatch.setattr(obtener_ajustes(), "cloudinary_url", "")
    sesion.add(Usuario(nombre="Otro", correo="otro@ejemplo.test", clave_hash="x"))
    sesion.commit()
    app.dependency_overrides[obtener_sesion] = lambda: sesion

    def como(nombre: str | None = None) -> TestClient:
        cliente = TestClient(app)
        if nombre:
            consulta = select(Usuario).where(Usuario.correo == f"{nombre}@ejemplo.test")
            cliente.cookies.set("sesion", crear_token_sesion(sesion.scalar(consulta).id, 0))
        return cliente

    yield como
    app.dependency_overrides.clear()


def horario(desde=10, hasta=12, fecha=FECHA):
    return {"fecha": fecha.isoformat(), "hora_inicio": desde, "hora_fin": hasta}


def reservar(entrar, cancha, desde=10, hasta=12) -> int:
    datos = horario(desde, hasta) | {"espacio_id": cancha.id}
    return entrar("cliente").post("/api/reservas", json=datos).json()["id"]


def pagar(entrar, reserva_id, quien="cliente"):
    salida = BytesIO()
    Image.new("RGB", (20, 20), "white").save(salida, "PNG")
    return entrar(quien).post(
        f"/api/reservas/{reserva_id}/comprobante",
        files={"archivo": ("yape.png", salida.getvalue(), "image/png")},
        data={"metodo": "yape", "numero_operacion": "123456"},
    )


def confirmada(entrar, cancha, desde=10, hasta=12) -> int:
    reserva_id = reservar(entrar, cancha, desde, hasta)
    pagar(entrar, reserva_id)
    entrar("duena").post(f"/api/dueno/reservas/{reserva_id}/aprobar")
    return reserva_id


@pytest.mark.parametrize(
    ("horas", "esperado"), [(72, "100"), (48, "100"), (47, "50"), (24, "50"), (23, "0")]
)
def test_politica_de_reembolso(horas, esperado):
    ahora = datetime.now(UTC)
    reserva = Reserva(
        estado=EstadoReserva.CONFIRMADA,
        inicio=ahora + timedelta(hours=horas),
        precio_total=Decimal("100.00"),
    )

    assert reembolso_cliente(reserva, ahora) == Decimal(esperado)


def test_el_comprobante_pasa_a_revision_y_es_privado(entrar, cancha):
    reserva_id = reservar(entrar, cancha)
    ruta = f"/api/reservas/{reserva_id}/comprobante"
    assert "Yape" in entrar("cliente").get(f"/api/reservas/{reserva_id}").json()["datos_pago"]

    respuesta = pagar(entrar, reserva_id)

    assert respuesta.json()["estado"] == "en_revision"
    assert respuesta.json()["vence_en"] is None
    assert entrar("cliente").get(ruta).status_code == 200
    assert entrar("duena").get(ruta).status_code == 200
    assert entrar("admin").get(ruta).status_code == 200
    assert entrar("otro").get(ruta).status_code == 404
    assert entrar().get(ruta).status_code == 401
    assert pagar(entrar, reserva_id).status_code == 409


def test_no_se_paga_una_reserva_vencida_ni_ajena(sesion, entrar, cancha):
    reserva_id = reservar(entrar, cancha)
    assert pagar(entrar, reserva_id, "otro").status_code == 404
    sesion.get(Reserva, reserva_id).vence_en = datetime.now(UTC) - timedelta(seconds=1)
    sesion.commit()

    assert pagar(entrar, reserva_id).status_code == 409


def test_el_dueno_aprueba_o_rechaza(entrar, cancha):
    primera, segunda = reservar(entrar, cancha, 8, 9), reservar(entrar, cancha, 9, 10)
    pagar(entrar, primera)
    pagar(entrar, segunda)
    duena = entrar("duena")
    pendientes = duena.get("/api/dueno/reservas?estado=en_revision").json()
    assert {r["numero_operacion"] for r in pendientes} == {"123456"}

    ruta = f"/api/dueno/reservas/{primera}"
    assert duena.post(f"{ruta}/aprobar").json()["estado"] == "confirmada"
    assert duena.post(f"{ruta}/rechazar", json={"motivo": "Tarde"}).status_code == 409
    rechazo = duena.post(
        f"/api/dueno/reservas/{segunda}/rechazar", json={"motivo": "El monto no coincide"}
    )
    assert rechazo.json()["estado"] == "rechazada"
    assert reservar(entrar, cancha, 9, 10)


def test_otro_dueno_no_toca_mis_reservas(sesion, entrar, cancha):
    reserva_id = reservar(entrar, cancha)
    pagar(entrar, reserva_id)
    otro = sesion.scalar(select(Usuario).where(Usuario.correo == "otro@ejemplo.test"))
    otro.rol, otro.dueno_aprobado = "dueno", True
    sesion.commit()

    assert entrar("otro").get("/api/dueno/reservas").json() == []
    for accion in ("aprobar", "cancelar"):
        ruta = f"/api/dueno/reservas/{reserva_id}/{accion}"
        assert entrar("otro").post(ruta).status_code == 404
    assert entrar("cliente").get("/api/dueno/reservas").status_code == 403


def test_reserva_presencial(entrar, cancha):
    datos = horario() | {"espacio_id": cancha.id, "nombre_contacto": "Luis"}

    creada = entrar("duena").post("/api/dueno/reservas", json=datos)

    assert creada.status_code == 201
    assert (creada.json()["estado"], creada.json()["cliente"]) == ("confirmada", "Luis")
    assert entrar("duena").post("/api/dueno/reservas", json=datos).status_code == 409
    assert entrar("cliente").post("/api/dueno/reservas", json=datos).status_code == 403


def test_cancelar_registra_el_reembolso_y_libera(entrar, cancha):
    reserva_id = confirmada(entrar, cancha)
    ruta = f"/api/reservas/{reserva_id}"
    antes = entrar("cliente").get(ruta).json()
    # El total cambia si la fecha cae en fin de semana, por eso no va un número fijo
    total = antes["precio_total"]
    assert antes["reembolso_si_cancela"] == total
    assert entrar("otro").post(f"{ruta}/cancelar").status_code == 404

    respuesta = entrar("cliente").post(f"{ruta}/cancelar").json()

    assert (respuesta["estado"], respuesta["monto_reembolso"]) == ("cancelada", total)
    assert entrar("cliente").post(f"{ruta}/cancelar").status_code == 409
    assert reservar(entrar, cancha)


def test_si_cancela_el_dueno_devuelve_todo(sesion, entrar, cancha):
    reserva_id = confirmada(entrar, cancha)
    reserva = sesion.get(Reserva, reserva_id)
    reserva.inicio = datetime.now(UTC) + timedelta(hours=2)
    reserva.fin = reserva.inicio + timedelta(hours=2)
    sesion.commit()

    respuesta = entrar("duena").post(f"/api/dueno/reservas/{reserva_id}/cancelar").json()

    assert respuesta["monto_reembolso"] == respuesta["precio_total"]


def test_reprogramar_una_sola_vez(entrar, cancha):
    reserva_id = confirmada(entrar, cancha)
    ruta = f"/api/reservas/{reserva_id}/reprogramar"
    cliente = entrar("cliente")

    assert cliente.post(ruta, json=horario(14, 17)).status_code == 409
    # Puede solaparse con sus propias horas
    movida = cliente.post(ruta, json=horario(11, 13))
    assert movida.status_code == 200
    assert movida.json()["puede_reprogramar"] is False
    assert cliente.post(ruta, json=horario(15, 17)).status_code == 409


def test_no_se_reprograma_encima_de_otra(entrar, cancha):
    reserva_id = confirmada(entrar, cancha)
    reservar(entrar, cancha, 14, 16)

    ruta = f"/api/reservas/{reserva_id}/reprogramar"

    assert entrar("cliente").post(ruta, json=horario(15, 17)).status_code == 409


def test_el_historial_muestra_vencidas_sin_esperar_a_la_tarea(sesion, entrar, cancha):
    reserva_id = reservar(entrar, cancha)
    sesion.get(Reserva, reserva_id).vence_en = datetime.now(UTC) - timedelta(seconds=1)
    sesion.commit()

    assert entrar("cliente").get("/api/reservas").json()[0]["estado"] == "vencida"
