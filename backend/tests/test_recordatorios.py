from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from starlette.requests import Request

from app import correo, limites
from app.datos_ejemplo import cargar, poner_clave
from app.db import obtener_sesion
from app.main import app
from app.modelos import Comprobante, Espacio, Reserva, TokenRecuperacion, Usuario
from app.recordatorios import enviar_recordatorios, limpiar_tokens

AHORA = datetime.now(UTC)
CLIENTE = "cliente@ejemplo.test"


@pytest.fixture
def enviados(monkeypatch, sesion):
    cargar(sesion)
    lista = []
    monkeypatch.setattr(correo, "despachar", lambda *datos: lista.append(datos))
    return lista


def reservar(sesion, estado, horas):
    cancha = sesion.scalar(select(Espacio).where(Espacio.nombre == "Cancha Los Álamos"))
    cliente = sesion.scalar(select(Usuario.id).where(Usuario.correo == CLIENTE))
    inicio = AHORA + timedelta(hours=horas)
    reserva = Reserva(
        espacio_id=cancha.id,
        cliente_id=cliente,
        inicio=inicio,
        fin=inicio + timedelta(hours=1),
        estado=estado,
        precio_total=80,
    )
    sesion.add(reserva)
    sesion.flush()
    return reserva


def test_cada_recordatorio_sale_una_sola_vez(sesion, enviados):
    proxima = reservar(sesion, "confirmada", 5)
    reservar(sesion, "confirmada", 30)
    revisar = reservar(sesion, "en_revision", 50)
    sesion.add(
        Comprobante(
            reserva_id=revisar.id,
            metodo="yape",
            numero_operacion="1234",
            archivo="x",
            creado_en=AHORA - timedelta(hours=3),
        )
    )

    assert enviar_recordatorios(sesion, AHORA) == 2
    assert enviar_recordatorios(sesion, AHORA) == 0
    assert [d[1] for d in enviados] == ["Tu reserva se acerca", "Sigue pendiente un comprobante"]

    # Al moverla de horario se le debe recordar otra vez
    proxima.inicio, proxima.fin = AHORA + timedelta(hours=8), AHORA + timedelta(hours=9)
    assert enviar_recordatorios(sesion, AHORA) == 1


def test_la_limpieza_respeta_los_tokens_vigentes(sesion, enviados):
    usuario = sesion.scalar(select(Usuario.id).where(Usuario.correo == CLIENTE))
    for i, (minutos, usado) in enumerate([(10, None), (-1, None), (10, AHORA)]):
        sesion.add(
            TokenRecuperacion(
                usuario_id=usuario,
                token_hash=str(i),
                expira_en=AHORA + timedelta(minutes=minutos),
                usado_en=usado,
            )
        )

    assert limpiar_tokens(sesion, AHORA) == 2
    assert sesion.scalar(select(TokenRecuperacion.token_hash)) == "0"


@pytest.fixture
def web(sesion, enviados):
    poner_clave(sesion, "clave-de-ejemplo")
    app.dependency_overrides[obtener_sesion] = lambda: sesion
    yield TestClient(app)
    app.dependency_overrides.clear()


def entrar(web, clave="mala"):
    return web.post("/api/auth/login", json={"correo": CLIENTE, "clave": clave}).status_code


def test_login_se_frena_tras_cinco_fallos(web):
    # Los aciertos no cuentan
    assert [entrar(web, "clave-de-ejemplo") for _ in range(8)] == [200] * 8
    assert [entrar(web) for _ in range(5)] == [401] * 5
    assert entrar(web, "clave-de-ejemplo") == 429


def test_recuperar_deja_de_enviar_y_luego_frena(web, sesion, enviados):
    pedir = lambda: web.post("/api/auth/recuperar", json={"correo": CLIENTE}).status_code

    assert [pedir() for _ in range(10)] == [202] * 10
    assert len(enviados) == 3
    assert sesion.scalar(select(func.count(TokenRecuperacion.id))) == 3
    assert pedir() == 429


@pytest.mark.parametrize("proxies, esperada", [(0, "testclient"), (1, "2.2.2.2")])
def test_no_se_fia_de_una_ip_inventada(monkeypatch, proxies, esperada):
    monkeypatch.setattr(limites.obtener_ajustes(), "proxies_de_confianza", proxies)
    cabeceras = [(b"x-forwarded-for", b"1.1.1.1, 2.2.2.2")]
    peticion = Request({"type": "http", "headers": cabeceras, "client": ("testclient", 1)})

    assert limites.ip_de(peticion) == esperada
