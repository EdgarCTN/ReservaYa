import pytest
from sqlalchemy import select

from app import crear_admin as comando
from app.crear_admin import crear_admin
from app.modelos import Rol, Usuario
from app.seguridad import verificar_clave


def test_crea_el_primer_administrador(sesion):
    crear_admin(sesion, "Ana", "Ana@Example.com", "clave-larga-de-prueba")

    admin = sesion.scalar(select(Usuario).where(Usuario.correo == "ana@example.com"))
    assert admin.rol == Rol.ADMIN
    assert verificar_clave("clave-larga-de-prueba", admin.clave_hash)

    with pytest.raises(ValueError, match="Ya hay una cuenta"):
        crear_admin(sesion, "Ana", "ana@example.com", "otra-clave-bien-larga")


def test_no_admite_una_clave_corta(sesion):
    with pytest.raises(ValueError, match="12 caracteres"):
        crear_admin(sesion, "Ana", "ana@example.com", "corta-123")


def test_el_comando_completo_crea_y_confirma(sesion, monkeypatch, capsys):
    respuestas = iter(["Ana", "ana@example.com"])
    monkeypatch.setattr("builtins.input", lambda _: next(respuestas))
    monkeypatch.setattr(comando, "getpass", lambda _: "clave-larga-de-prueba")
    # Sobre la base de pruebas, con la sesión cerrándose de verdad al final
    monkeypatch.setattr(comando, "crear_motor", lambda _: sesion.get_bind())

    comando.main()

    assert "Administrador creado: ana@example.com" in capsys.readouterr().out
