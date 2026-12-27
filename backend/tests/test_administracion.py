from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.datos_ejemplo import cargar
from app.db import obtener_sesion
from app.main import app
from app.modelos import (
    Bloqueo,
    Comprobante,
    Espacio,
    EstadoReserva,
    Reserva,
    Usuario,
)
from app.reservas import LIMA, momento
from app.seguridad import crear_token_sesion

HOY = datetime.now(LIMA).date()
AYER = HOY - timedelta(days=1)


@pytest.fixture
def cancha(sesion):
    cargar(sesion)
    # La reserva de ejemplo estorbaría en las cuentas
    sesion.query(Reserva).delete()
    sesion.query(Bloqueo).delete()
    sesion.add(Usuario(nombre="Otro", correo="otro@ejemplo.test", clave_hash="x", rol="dueno"))
    sesion.commit()
    return sesion.scalar(select(Espacio).where(Espacio.nombre == "Cancha Los Álamos"))


def id_de(sesion, nombre):
    return sesion.scalar(select(Usuario.id).where(Usuario.correo == f"{nombre}@ejemplo.test"))


@pytest.fixture
def entrar(sesion, cancha):
    app.dependency_overrides[obtener_sesion] = lambda: sesion

    def como(nombre: str | None = None) -> TestClient:
        cliente = TestClient(app)
        if nombre:
            usuario = sesion.get(Usuario, id_de(sesion, nombre))
            token = crear_token_sesion(usuario.id, usuario.version_sesion)
            cliente.cookies.set("sesion", token)
        return cliente

    yield como
    app.dependency_overrides.clear()


def guardar_reserva(sesion, cancha, dia=AYER, desde=10, hasta=12, **cambios) -> Reserva:
    datos = {
        "espacio_id": cancha.id,
        "cliente_id": id_de(sesion, "cliente"),
        "inicio": momento(dia, desde),
        "fin": momento(dia, hasta),
        "estado": EstadoReserva.CONFIRMADA,
        "precio_total": 180,
    }
    reserva = Reserva(**(datos | cambios))
    sesion.add(reserva)
    sesion.commit()
    return reserva


def test_reporte_de_ingresos_y_ocupacion(sesion, entrar, cancha):
    guardar_reserva(sesion, cancha)
    devuelta_a_medias = guardar_reserva(
        sesion, cancha, desde=14, hasta=15, estado="cancelada", monto_reembolso=50
    )
    # Cancelada sin haber pagado: no suma nada
    guardar_reserva(sesion, cancha, desde=16, hasta=17, estado="cancelada", monto_reembolso=0)
    sesion.add(
        Comprobante(
            reserva_id=devuelta_a_medias.id, metodo="yape", numero_operacion="1234", archivo="x"
        )
    )
    sesion.add(Bloqueo(espacio_id=cancha.id, inicio=momento(AYER, 20), fin=momento(AYER, 23)))
    sesion.commit()
    ruta = f"/api/dueno/reportes?desde={AYER}&hasta={AYER}&espacio_id={cancha.id}"

    total = entrar("duena").get(ruta).json()["total"]

    # Abre de 8 a 23 (15 horas) y 3 están bloqueadas
    assert (total["reservas"], total["horas_reservadas"], total["horas_disponibles"]) == (1, 2, 12)
    assert total["ocupacion"] == 16.7
    assert total["ingresos"] == "310.00"


def test_calendario_solo_con_lo_vigente_y_propio(sesion, entrar, cancha):
    guardar_reserva(sesion, cancha)
    guardar_reserva(sesion, cancha, desde=14, hasta=15, estado="cancelada")
    sesion.add(Bloqueo(espacio_id=cancha.id, inicio=momento(AYER, 20), fin=momento(AYER, 23)))
    sesion.commit()
    ruta = f"/api/dueno/calendario?desde={AYER}&hasta={HOY}"

    eventos = entrar("duena").get(ruta).json()

    assert [(e["tipo"], e["titulo"]) for e in eventos] == [
        ("reserva", "Cliente de prueba"),
        ("bloqueo", "Bloqueado"),
    ]
    assert entrar("otro").get(f"{ruta}&espacio_id={cancha.id}").json() == []
    assert entrar("cliente").get(ruta).status_code == 403
    largo = f"/api/dueno/calendario?desde={HOY}&hasta={HOY + timedelta(days=60)}"
    assert entrar("duena").get(largo).status_code == 422


def test_calificar_solo_una_vez_y_despues_de_usar(sesion, entrar, cancha):
    usada = guardar_reserva(sesion, cancha)
    futura = guardar_reserva(sesion, cancha, dia=HOY + timedelta(days=5))
    cliente = entrar("cliente")
    nota = {"puntuacion": 4, "comentario": "Buena cancha"}

    assert cliente.post(f"/api/reservas/{futura.id}/calificacion", json=nota).status_code == 409
    creada = cliente.post(f"/api/reservas/{usada.id}/calificacion", json=nota)
    assert (creada.status_code, creada.json()["puntuacion"]) == (201, 4)
    assert cliente.post(f"/api/reservas/{usada.id}/calificacion", json=nota).status_code == 409

    publicas = entrar().get(f"/api/espacios/{cancha.id}/calificaciones").json()
    assert (publicas["promedio"], publicas["total"]) == (4.0, 1)
    assert publicas["opiniones"][0]["autor"] == "Cliente"


def test_el_admin_aprueba_duenos_y_espacios(sesion, entrar, cancha):
    cancha.estado = "pendiente"
    sesion.commit()
    admin = entrar("admin")
    otro = id_de(sesion, "otro")

    pendientes = admin.get("/api/admin/usuarios?por_aprobar=true").json()
    assert [u["id"] for u in pendientes] == [otro]
    ruta = f"/api/admin/usuarios/{otro}/aprobacion"
    assert admin.put(ruta, json={"aprobado": True}).json()["dueno_aprobado"] is True

    rechazo = admin.post(f"/api/admin/espacios/{cancha.id}/rechazar", json={"motivo": "Sin foto"})
    assert rechazo.json()["motivo_rechazo"] == "Sin foto"
    aprobado = admin.post(f"/api/admin/espacios/{cancha.id}/aprobar").json()
    assert (aprobado["estado"], aprobado["motivo_rechazo"]) == ("aprobado", None)


def test_desactivar_cierra_la_sesion(sesion, entrar):
    admin = entrar("admin")
    cliente = entrar("cliente")
    ruta = f"/api/admin/usuarios/{id_de(sesion, 'cliente')}/activo"

    admin.put(ruta, json={"activo": False})
    assert cliente.get("/api/auth/yo").status_code == 401
    admin.put(ruta, json={"activo": True})
    assert cliente.get("/api/auth/yo").status_code == 401
    propia = f"/api/admin/usuarios/{id_de(sesion, 'admin')}/activo"
    assert admin.put(propia, json={"activo": False}).status_code == 409


@pytest.mark.parametrize("quien", [None, "cliente", "duena"])
def test_solo_el_admin_entra_a_sus_rutas(entrar, quien):
    codigos = {
        entrar(quien).get(f"/api/admin/{r}").status_code
        for r in ("usuarios", "espacios", "categorias", "reclamos")
    }

    assert codigos == ({401} if quien is None else {403})


def test_reclamo_y_respuesta(sesion, entrar, cancha):
    reserva = guardar_reserva(sesion, cancha)
    datos = {"asunto": "Cobro", "mensaje": "No me devolvieron el dinero", "reserva_id": reserva.id}

    assert entrar("otro").post("/api/reclamos", json=datos).status_code == 404
    creado = entrar("cliente").post("/api/reclamos", json=datos).json()
    assert entrar("duena").get("/api/reclamos").json() == []
    admin = entrar("admin")
    assert admin.get("/api/admin/reclamos?abiertos=true").json()[0]["usuario"]
    ruta = f"/api/admin/reclamos/{creado['id']}/resolver"
    admin.post(ruta, json={"respuesta": "Ya se coordinó la devolución"})

    assert entrar("cliente").get("/api/reclamos").json()[0]["respuesta"]
    assert admin.get("/api/admin/reclamos?abiertos=true").json() == []
