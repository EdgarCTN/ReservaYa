import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError
from starlette.requests import Request

from app import limites
from app.config import Ajustes, obtener_ajustes
from app.main import app
from app.permisos import no_encontrado
from app.proteccion import MAX_PETICION

cliente = TestClient(app)

PRODUCCION = {
    "entorno": "produccion",
    "jwt_secreto": "0123456789abcdef0123456789abcdef",
    "postgres_password": "kV9-rT2mQx7Lp4",
    "url_frontend": "https://reservaya.example.com",
    "cors_origenes": "https://reservaya.example.com",
    "secreto_origen": "fedcba9876543210fedcba9876543210",
}


def peticion(*reenviadas: str) -> Request:
    cabeceras = [(b"x-forwarded-for", r.encode()) for r in reenviadas]
    return Request({"type": "http", "headers": cabeceras, "client": ("10.0.0.1", 1)})


def test_produccion_acepta_una_configuracion_segura():
    assert Ajustes(**PRODUCCION).entorno == "produccion"


@pytest.mark.parametrize(
    "campo, valor",
    [
        ("jwt_secreto", "a" * 40),
        ("jwt_secreto", "cambia-esto-por-una-clave-larga-123456"),
        ("postgres_password", "cambia_esta_clave"),
        ("postgres_password", "corta"),
        ("url_frontend", "http://reservaya.example.com"),
        ("cors_origenes", "*"),
        ("entorno", "Produccion"),
        ("secreto_origen", ""),
        ("database_url", "postgresql://u:clave@ejemplo.test/bd"),
        ("database_url", "esto no es una direccion kV9-rT2mQx7Lp4"),
    ],
)
def test_produccion_no_arranca_con_valores_inseguros(campo, valor):
    with pytest.raises(ValidationError) as error:
        Ajustes(**PRODUCCION | {campo: valor})
    # El mensaje acaba en los registros: no puede llevar ninguna clave
    assert PRODUCCION["postgres_password"] not in str(error.value)


def test_en_render_no_se_admite_el_modo_desarrollo(monkeypatch):
    monkeypatch.setenv("RENDER", "true")
    with pytest.raises(ValidationError):
        Ajustes(**PRODUCCION | {"entorno": "desarrollo"})


def test_la_ip_sale_de_lo_que_anadio_nuestro_proxy(monkeypatch):
    monkeypatch.setattr(obtener_ajustes(), "proxies_de_confianza", 1)
    # La primera cabecera la inventa el cliente; la segunda la agrega el proxy
    assert limites.ip_de(peticion("1.1.1.1", "2.2.2.2")) == "2.2.2.2"
    assert limites.ip_de(peticion("1.1.1.1, 2.2.2.2")) == "2.2.2.2"
    assert limites.ip_de(peticion()) == "10.0.0.1"


def test_sin_proxies_la_cabecera_no_cuenta(monkeypatch):
    monkeypatch.setattr(obtener_ajustes(), "proxies_de_confianza", 0)
    assert limites.ip_de(peticion("1.1.1.1")) == "10.0.0.1"


def test_limite_de_registros_por_ip():
    for _ in range(20):
        limites.contar_registro(peticion())
    with pytest.raises(HTTPException) as error:
        limites.contar_registro(peticion())
    assert error.value.status_code == 429


def test_cabeceras_de_seguridad():
    cabeceras = cliente.get("/api/salud").headers
    assert cabeceras["x-content-type-options"] == "nosniff"
    assert cabeceras["x-frame-options"] == "DENY"
    assert cabeceras["cache-control"] == "no-store"


def test_rechaza_peticiones_enormes():
    grande = b"x" * (MAX_PETICION + 1)
    assert cliente.post("/api/auth/login", content=grande).status_code == 413

    # Sin tamaño declarado (por partes) también se corta
    def por_partes():
        for _ in range(7):
            yield b"x" * (1024 * 1024)

    assert cliente.post("/api/auth/login", content=por_partes()).status_code == 413


def test_cada_404_es_una_excepcion_nueva():
    assert no_encontrado() is not no_encontrado()


def test_la_cadena_de_neon_usa_el_controlador_correcto():
    cadena = "postgresql://u:clave@ejemplo.test/bd?sslmode=require&channel_binding=require"
    url = Ajustes(**PRODUCCION | {"database_url": cadena}).url_bd
    assert url.drivername == "postgresql+psycopg"
    assert url.query["channel_binding"] == "require"


def test_con_secreto_de_origen_solo_pasa_el_proxy(monkeypatch):
    secreto = PRODUCCION["secreto_origen"]
    monkeypatch.setattr(obtener_ajustes(), "secreto_origen", secreto)
    ruta = "/api/openapi.json"

    assert cliente.get(ruta).status_code == 403
    assert cliente.get(ruta, headers={"x-origin-secret": "otro"}).status_code == 403
    assert cliente.get(ruta, headers={"x-origin-secret": secreto}).status_code == 200
    # Render y el programador externo no conocen el secreto
    assert cliente.get("/api/salud").status_code == 200
