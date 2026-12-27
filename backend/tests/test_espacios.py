from datetime import timedelta
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import select

from app.config import obtener_ajustes
from app.datos_ejemplo import cargar
from app.db import obtener_sesion
from app.main import app
from app.modelos import Categoria, Espacio, Reserva, Rol, Usuario
from app.seguridad import crear_token_sesion


@pytest.fixture
def entrar(sesion, tmp_path, monkeypatch):
    """Devuelve una función que crea un cliente con la sesión de quien se pida."""
    cargar(sesion)
    monkeypatch.setattr(obtener_ajustes(), "carpeta_archivos", str(tmp_path))
    monkeypatch.setattr(obtener_ajustes(), "cloudinary_url", "")
    app.dependency_overrides[obtener_sesion] = lambda: sesion

    def como(nombre: str | None = None) -> TestClient:
        cliente = TestClient(app)
        if nombre:
            consulta = select(Usuario).where(Usuario.correo == f"{nombre}@ejemplo.test")
            usuario = sesion.scalar(consulta)
            cliente.cookies.set("sesion", crear_token_sesion(usuario.id, 0))
        return cliente

    yield como
    app.dependency_overrides.clear()


@pytest.fixture
def datos(sesion, entrar):
    categoria = sesion.scalar(select(Categoria).where(Categoria.slug == "cancha"))
    return {
        "categoria_id": categoria.id,
        "nombre": "Cancha nueva",
        "descripcion": "Una cancha ficticia de prueba",
        "distrito": "Surco",
        "direccion": "Av. de Ejemplo 456",
        "capacidad": 12,
        "precio_hora": "80.00",
        "atributos": {"superficie": "losa"},
    }


@pytest.fixture
def espacio_id(sesion, entrar):
    return sesion.scalar(select(Espacio.id).order_by(Espacio.id))


@pytest.fixture
def otro_dueno(sesion, entrar):
    sesion.add(
        Usuario(
            nombre="Otro",
            correo="otro@ejemplo.test",
            clave_hash="x",
            rol=Rol.DUENO,
            dueno_aprobado=True,
        )
    )
    sesion.commit()
    return entrar("otro")


def foto(formato="JPEG"):
    salida = BytesIO()
    exif = Image.Exif()
    exif[0x010F] = "Camara secreta"
    Image.new("RGB", (40, 30), "green").save(salida, formato, exif=exif)
    return {"archivo": ("foto.jpg", salida.getvalue(), "image/jpeg")}


def test_el_espacio_nuevo_queda_pendiente_y_oculto(entrar, datos):
    respuesta = entrar("duena").post("/api/espacios", json=datos)

    assert respuesta.status_code == 201
    ruta = f"/api/espacios/{respuesta.json()['id']}"
    assert respuesta.json()["estado"] == "pendiente"
    assert entrar().get(ruta).status_code == 404
    assert entrar("cliente").get(ruta).status_code == 404
    assert entrar("admin").get(ruta).status_code == 200


def test_quien_no_es_dueno_aprobado_no_publica(sesion, entrar, datos):
    assert entrar("cliente").post("/api/espacios", json=datos).status_code == 403
    assert entrar().post("/api/espacios", json=datos).status_code == 401
    duena = sesion.scalar(select(Usuario).where(Usuario.rol == Rol.DUENO))
    duena.dueno_aprobado = False
    sesion.commit()
    assert entrar("duena").post("/api/espacios", json=datos).status_code == 403


@pytest.mark.parametrize(
    "atributos",
    [{}, {"superficie": "arena"}, {"superficie": "losa", "techada": "sí"}, {"piscina": True}],
)
def test_valida_los_atributos_de_la_categoria(entrar, datos, atributos):
    respuesta = entrar("duena").post("/api/espacios", json=datos | {"atributos": atributos})

    assert respuesta.status_code == 422


def test_no_se_puede_fijar_el_estado(entrar, datos):
    respuesta = entrar("duena").post("/api/espacios", json=datos | {"estado": "aprobado"})

    assert respuesta.status_code == 422


def test_un_dueno_no_toca_espacios_ajenos(otro_dueno, datos, espacio_id):
    ruta = f"/api/espacios/{espacio_id}"

    assert otro_dueno.put(ruta, json=datos).status_code == 404
    assert otro_dueno.put(f"{ruta}/horarios", json=[]).status_code == 404
    assert otro_dueno.post(f"{ruta}/fotos", files=foto()).status_code == 404
    assert otro_dueno.get(f"{ruta}/bloqueos").status_code == 404


def test_horarios_cruzados_no_borran_los_anteriores(entrar, espacio_id):
    ruta = f"/api/espacios/{espacio_id}"
    cruzados = [
        {"dia_semana": 0, "hora_inicio": 8, "hora_fin": 12},
        {"dia_semana": 0, "hora_inicio": 11, "hora_fin": 14},
    ]

    assert entrar("duena").put(f"{ruta}/horarios", json=cruzados).status_code == 409
    assert len(entrar().get(ruta).json()["horarios"]) == 7
    nuevos = [{"dia_semana": 0, "hora_inicio": 18, "hora_fin": 24}]
    assert entrar("duena").put(f"{ruta}/horarios", json=nuevos).json()["horarios"] == nuevos


def test_guarda_franjas_de_precio(entrar, espacio_id):
    franja = {"dia_semana": 5, "hora_inicio": 18, "hora_fin": 23, "precio_hora": "130.00"}

    respuesta = entrar("duena").put(f"/api/espacios/{espacio_id}/franjas", json=[franja])

    assert respuesta.json()["franjas"] == [franja]


def test_subir_ver_y_borrar_una_foto(entrar, espacio_id, tmp_path):
    duena = entrar("duena")
    ruta = f"/api/espacios/{espacio_id}/fotos"
    creada = duena.post(ruta, files=foto()).json()

    servida = entrar().get(creada["url"])
    imagen = Image.open(BytesIO(servida.content))
    assert imagen.format == "WEBP"
    assert not imagen.getexif()
    assert duena.delete(f"{ruta}/{creada['id']}").status_code == 204
    assert list(tmp_path.iterdir()) == []


@pytest.mark.parametrize(
    ("contenido", "codigo"),
    [(b"<script>alert(1)</script>", 422), (b"0" * (5 * 1024 * 1024 + 1), 413)],
)
def test_rechaza_archivos_que_no_valen(entrar, espacio_id, contenido, codigo):
    archivo = {"archivo": ("foto.jpg", contenido, "image/jpeg")}

    respuesta = entrar("duena").post(f"/api/espacios/{espacio_id}/fotos", files=archivo)

    assert respuesta.status_code == codigo


def test_limite_de_fotos(entrar, espacio_id):
    duena = entrar("duena")
    ruta = f"/api/espacios/{espacio_id}/fotos"
    for _ in range(8):
        assert duena.post(ruta, files=foto()).status_code == 201

    assert duena.post(ruta, files=foto()).status_code == 409


def test_bloqueos_respetan_las_reservas(sesion, entrar, espacio_id):
    duena = entrar("duena")
    ruta = f"/api/espacios/{espacio_id}/bloqueos"
    reserva = sesion.scalar(select(Reserva))
    encima = {"inicio": reserva.inicio.isoformat(), "fin": reserva.fin.isoformat()}
    despues = {
        "inicio": reserva.fin.isoformat(),
        "fin": (reserva.fin + timedelta(hours=1)).isoformat(),
    }

    assert duena.post(ruta, json=encima).status_code == 409
    creado = duena.post(ruta, json=despues)
    assert creado.status_code == 201
    assert duena.delete(f"{ruta}/{creado.json()['id']}").status_code == 204
    sin_zona = {"inicio": "2030-01-01T10:00:00", "fin": "2030-01-01T11:00:00"}
    assert duena.post(ruta, json=sin_zona).status_code == 422


def test_solo_el_admin_crea_categorias_y_sirven_sin_tocar_codigo(entrar, datos):
    nueva = {
        "nombre": "Piscina",
        "slug": "piscina",
        "esquema_atributos": {"metros": {"tipo": "numero", "obligatorio": True}},
    }
    assert entrar("duena").post("/api/categorias", json=nueva).status_code == 403
    creada = entrar("admin").post("/api/categorias", json=nueva)

    espacio = datos | {"categoria_id": creada.json()["id"], "atributos": {"metros": 25}}
    assert entrar("duena").post("/api/espacios", json=espacio).status_code == 201
    assert len(entrar().get("/api/categorias").json()) == 5


def test_la_ficha_de_un_dueno_desactivado_deja_de_ser_publica(sesion, entrar, espacio_id):
    ruta = f"/api/espacios/{espacio_id}"
    assert entrar().get(ruta).status_code == 200

    duena = sesion.scalar(select(Usuario).where(Usuario.correo == "duena@ejemplo.test"))
    duena.activo = False
    sesion.commit()

    assert entrar().get(ruta).status_code == 404
    assert entrar("cliente").get(ruta).status_code == 404
    # El administrador sigue pudiendo revisarlo
    assert entrar("admin").get(ruta).status_code == 200


def test_no_se_aceptan_horarios_interminables(entrar, espacio_id):
    tramo = {"dia_semana": 0, "hora_inicio": 8, "hora_fin": 9}
    ruta = f"/api/espacios/{espacio_id}/horarios"
    assert entrar("duena").put(ruta, json=[tramo] * 169).status_code == 422
