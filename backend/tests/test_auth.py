from datetime import UTC, datetime, timedelta

import jwt
import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select, update

from app import correo
from app.datos_ejemplo import cargar, poner_clave
from app.db import obtener_sesion
from app.dependencias import requiere_rol
from app.main import app
from app.modelos import Rol, TokenRecuperacion, Usuario

DATOS = {"nombre": "Ana Prueba", "correo": "Ana@Example.com", "clave": "clave-segura-1"}
LOGIN = {"correo": "ana@example.com", "clave": "clave-segura-1"}


@pytest.fixture
def cliente(sesion):
    app.dependency_overrides[obtener_sesion] = lambda: sesion
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def enlaces(monkeypatch):
    """Captura los enlaces que se habrían enviado por correo."""
    enviados = []
    monkeypatch.setattr(
        "app.api.auth.enviar_recuperacion", lambda destino, enlace: enviados.append(enlace)
    )
    return enviados


def registrar(cliente, **extra):
    return cliente.post("/api/auth/registro", json=DATOS | extra)


def pedir_token(cliente, enlaces):
    cliente.post("/api/auth/recuperar", json={"correo": LOGIN["correo"]})
    return enlaces[-1].split("#")[1]


def test_registro_guarda_hash_y_abre_sesion(cliente, sesion):
    respuesta = registrar(cliente)

    assert respuesta.status_code == 201
    assert respuesta.json()["rol"] == "cliente"
    assert "clave_hash" not in respuesta.json()
    cookie = respuesta.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie
    assert sesion.scalar(select(Usuario.clave_hash)).startswith("$argon2id$")
    assert cliente.get("/api/auth/yo").json()["correo"] == "ana@example.com"


def test_dueno_queda_sin_aprobar(cliente):
    cuerpo = registrar(cliente, quiere_publicar=True).json()

    assert (cuerpo["rol"], cuerpo["dueno_aprobado"]) == ("dueno", False)


def test_no_se_puede_elegir_el_rol(cliente):
    assert registrar(cliente, rol="admin").status_code == 422


def test_correo_repetido(cliente):
    registrar(cliente)

    assert registrar(cliente, correo="ANA@example.com").status_code == 409


def test_login_y_logout(cliente):
    registrar(cliente)
    cliente.cookies.clear()

    assert cliente.post("/api/auth/login", json=LOGIN).status_code == 200
    assert cliente.post("/api/auth/logout").status_code == 204
    assert cliente.get("/api/auth/yo").status_code == 401


def test_login_no_distingue_correo_de_clave(cliente):
    registrar(cliente)
    mala_clave = cliente.post("/api/auth/login", json=LOGIN | {"clave": "otra"})
    sin_cuenta = cliente.post("/api/auth/login", json=LOGIN | {"correo": "no@example.com"})

    assert mala_clave.status_code == sin_cuenta.status_code == 401
    assert mala_clave.json() == sin_cuenta.json()


def test_usuario_desactivado_pierde_el_acceso(cliente, sesion):
    registrar(cliente)
    sesion.execute(update(Usuario).values(activo=False))

    assert cliente.get("/api/auth/yo").status_code == 401
    assert cliente.post("/api/auth/login", json=LOGIN).status_code == 401


def test_rechaza_un_token_firmado_con_otra_clave(cliente):
    falso = jwt.encode(
        {"sub": "1", "ver": 0, "exp": datetime.now(UTC) + timedelta(hours=1)},
        "x" * 40,
        algorithm="HS256",
    )
    cliente.cookies.set("sesion", falso)

    assert cliente.get("/api/auth/yo").status_code == 401


@pytest.mark.parametrize(("rol", "codigo"), [(Rol.CLIENTE, 403), (Rol.ADMIN, 200)])
def test_control_por_rol(cliente, sesion, rol, codigo):
    # Ruta de prueba: las rutas reales de administrador llegan en la fase 7
    privada = FastAPI()
    privada.get("/admin", dependencies=[Depends(requiere_rol(Rol.ADMIN))])(lambda: {})
    privada.dependency_overrides[obtener_sesion] = lambda: sesion
    registrar(cliente)
    sesion.execute(update(Usuario).values(rol=rol))
    otro = TestClient(privada)
    otro.cookies.set("sesion", cliente.cookies["sesion"])

    assert otro.get("/admin").status_code == codigo


def test_restablecer_cambia_la_clave_y_cierra_sesiones(cliente, enlaces):
    registrar(cliente)
    token = pedir_token(cliente, enlaces)
    nueva = {"token": token, "clave": "clave-nueva-22"}

    assert cliente.post("/api/auth/restablecer", json=nueva).status_code == 200
    assert cliente.get("/api/auth/yo").status_code == 401
    assert cliente.post("/api/auth/login", json=LOGIN).status_code == 401
    assert (
        cliente.post("/api/auth/login", json=LOGIN | {"clave": "clave-nueva-22"}).status_code
        == 200
    )
    # El mismo enlace no sirve dos veces
    assert cliente.post("/api/auth/restablecer", json=nueva).status_code == 400


def test_enlace_vencido(cliente, sesion, enlaces):
    registrar(cliente)
    token = pedir_token(cliente, enlaces)
    sesion.execute(update(TokenRecuperacion).values(expira_en=datetime.now(UTC)))

    respuesta = cliente.post(
        "/api/auth/restablecer", json={"token": token, "clave": "clave-nueva-22"}
    )
    assert respuesta.status_code == 400


def test_recuperar_no_revela_si_existe(cliente, enlaces):
    registrar(cliente)
    existe = cliente.post("/api/auth/recuperar", json={"correo": LOGIN["correo"]})
    no_existe = cliente.post("/api/auth/recuperar", json={"correo": "no@example.com"})

    assert existe.status_code == no_existe.status_code == 202
    assert existe.json() == no_existe.json()
    assert len(enlaces) == 1


def test_fuera_de_desarrollo_no_se_registra_el_enlace(monkeypatch, caplog):
    monkeypatch.setattr(correo.obtener_ajustes(), "entorno", "produccion")
    correo.enviar_recuperacion("ana@example.com", "http://sitio.test/restablecer#secreto")

    assert "secreto" not in caplog.text


def test_las_cuentas_de_ejemplo_pueden_entrar(cliente, sesion):
    cargar(sesion)

    assert poner_clave(sesion, "clave-de-ejemplo") == 3
    datos = {"correo": "admin@ejemplo.test", "clave": "clave-de-ejemplo"}
    assert cliente.post("/api/auth/login", json=datos).json()["rol"] == "admin"
