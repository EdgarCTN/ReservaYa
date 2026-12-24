from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.datos_ejemplo import cargar
from app.db import obtener_sesion
from app.main import app
from app.modelos import Bloqueo, Espacio, EstadoReserva, FranjaPrecio, Reserva, Usuario
from app.reservas import LIMA, momento, vencer_reservas
from app.seguridad import crear_token_sesion

FECHA = datetime.now(LIMA).date() + timedelta(days=10)


@pytest.fixture
def cancha(sesion):
    cargar(sesion)
    return sesion.scalar(select(Espacio).where(Espacio.nombre == "Cancha Los Álamos"))


@pytest.fixture
def entrar(sesion, cancha):
    app.dependency_overrides[obtener_sesion] = lambda: sesion

    def como(nombre: str | None = None) -> TestClient:
        cliente = TestClient(app)
        if nombre:
            consulta = select(Usuario).where(Usuario.correo == f"{nombre}@ejemplo.test")
            cliente.cookies.set("sesion", crear_token_sesion(sesion.scalar(consulta).id, 0))
        return cliente

    yield como
    app.dependency_overrides.clear()


def pedido(cancha, desde=10, hasta=12, fecha=FECHA):
    return {
        "espacio_id": cancha.id,
        "fecha": fecha.isoformat(),
        "hora_inicio": desde,
        "hora_fin": hasta,
    }


def libres(cliente, cancha):
    ruta = f"/api/espacios/{cancha.id}/disponibilidad?fecha={FECHA}"
    return [h["hora"] for h in cliente.get(ruta).json()["horas"]]


def test_reservar_guarda_en_utc_y_ocupa_las_horas(entrar, cancha):
    respuesta = entrar("cliente").post("/api/reservas", json=pedido(cancha))

    assert respuesta.status_code == 201
    cuerpo = respuesta.json()
    assert cuerpo["estado"] == "pendiente_pago"
    # Las 10:00 de Lima son las 15:00 UTC
    assert datetime.fromisoformat(cuerpo["inicio"]).astimezone(UTC).hour == 15
    assert libres(entrar(), cancha)[:4] == [8, 9, 12, 13]


def test_el_precio_lo_calcula_el_servidor_con_las_franjas(sesion, entrar, cancha):
    sesion.query(FranjaPrecio).filter_by(espacio_id=cancha.id).delete()
    sesion.add(
        FranjaPrecio(
            espacio_id=cancha.id,
            dia_semana=FECHA.weekday(),
            hora_inicio=11,
            hora_fin=13,
            precio_hora=150,
        )
    )
    cliente = entrar("cliente")

    trampa = pedido(cancha) | {"precio_total": 1}
    assert cliente.post("/api/reservas", json=trampa).status_code == 422
    creada = cliente.post("/api/reservas", json=pedido(cancha)).json()
    assert creada["precio_total"] == "240.00"


@pytest.mark.parametrize(
    "cambios",
    [
        {"hora_inicio": 7, "hora_fin": 9},
        {"hora_inicio": 22, "hora_fin": 24},
        {"fecha": (FECHA - timedelta(days=20)).isoformat()},
        {"fecha": (FECHA + timedelta(days=200)).isoformat()},
        {"espacio_id": 999999},
    ],
)
def test_rechaza_pedidos_fuera_de_las_reglas(entrar, cancha, cambios):
    respuesta = entrar("cliente").post("/api/reservas", json=pedido(cancha) | cambios)

    assert respuesta.status_code == 409


def test_rechaza_cruces_y_bloqueos(sesion, entrar, cancha):
    sesion.add(Bloqueo(espacio_id=cancha.id, inicio=momento(FECHA, 15), fin=momento(FECHA, 17)))
    cliente = entrar("cliente")
    cliente.post("/api/reservas", json=pedido(cancha))

    assert cliente.post("/api/reservas", json=pedido(cancha, 11, 13)).status_code == 409
    assert cliente.post("/api/reservas", json=pedido(cancha, 16, 18)).status_code == 409
    assert cliente.post("/api/reservas", json=pedido(cancha, 12, 14)).status_code == 201


def test_una_reserva_vencida_libera_el_horario(sesion, entrar, cancha):
    cliente = entrar("cliente")
    primera = cliente.post("/api/reservas", json=pedido(cancha)).json()
    sesion.get(Reserva, primera["id"]).vence_en = datetime.now(UTC) - timedelta(seconds=1)
    sesion.commit()

    # Antes de que pase la tarea ya se muestra libre y se puede reservar
    assert 10 in libres(entrar(), cancha)
    assert cliente.post("/api/reservas", json=pedido(cancha)).status_code == 201
    assert cliente.get(f"/api/reservas/{primera['id']}").json()["estado"] == "vencida"


def test_la_tarea_solo_vence_las_que_no_tienen_comprobante(sesion, entrar, cancha):
    cliente = entrar("cliente")
    a = cliente.post("/api/reservas", json=pedido(cancha, 8, 9)).json()["id"]
    b = cliente.post("/api/reservas", json=pedido(cancha, 9, 10)).json()["id"]
    sesion.get(Reserva, b).estado = EstadoReserva.EN_REVISION
    sesion.commit()

    assert vencer_reservas(sesion, datetime.now(UTC) + timedelta(minutes=16)) == 1
    estados = [sesion.get(Reserva, i).estado for i in (a, b)]
    assert estados == ["vencida", "en_revision"]


def test_limite_de_reservas_sin_pagar(entrar, cancha):
    cliente = entrar("cliente")
    for hora in (8, 10, 12):
        assert cliente.post("/api/reservas", json=pedido(cancha, hora, hora + 1)).status_code == 201

    assert cliente.post("/api/reservas", json=pedido(cancha, 14, 15)).status_code == 409


def test_cada_cliente_ve_solo_sus_reservas(sesion, entrar, cancha):
    creada = entrar("cliente").post("/api/reservas", json=pedido(cancha)).json()
    sesion.add(Usuario(nombre="Otro", correo="otro@ejemplo.test", clave_hash="x"))
    sesion.commit()

    assert entrar("otro").get("/api/reservas").json() == []
    assert entrar("otro").get(f"/api/reservas/{creada['id']}").status_code == 404
    assert entrar("duena").post("/api/reservas", json=pedido(cancha)).status_code == 403
    assert entrar().post("/api/reservas", json=pedido(cancha)).status_code == 401


def test_busqueda_con_filtros(entrar, cancha):
    buscar = lambda consulta: entrar().get(f"/api/espacios?{consulta}").json()["resultados"]
    nombres = lambda consulta: [r["nombre"] for r in buscar(consulta)]

    assert len(nombres("")) == 4
    assert nombres("categoria=cancha&distrito=surco&capacidad=10") == ["Cancha Los Álamos"]
    assert nombres("capacidad=50") == ["Terraza La Huerta"]
    assert "Terraza La Huerta" not in nombres("precio_max=120")
    con_hora = f"categoria=cancha&fecha={FECHA}&hora=10&duracion=2"
    assert buscar(con_hora)[0]["precio_total"] is not None
    entrar("cliente").post("/api/reservas", json=pedido(cancha))
    assert nombres(con_hora) == []
    assert entrar().get("/api/espacios?hora=10").status_code == 422


def test_un_espacio_no_aprobado_no_aparece(sesion, entrar, cancha):
    cancha.estado = "pendiente"
    sesion.commit()

    assert entrar().get("/api/espacios?categoria=cancha").json()["total"] == 0
    assert entrar("cliente").post("/api/reservas", json=pedido(cancha)).status_code == 409
    ruta = f"/api/espacios/{cancha.id}/disponibilidad?fecha={FECHA}"
    assert entrar().get(ruta).status_code == 404
