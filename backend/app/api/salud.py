from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter(tags=["salud"])


class Salud(BaseModel):
    estado: str
    servicio: str


@router.get("/salud", response_model=Salud)
def salud() -> Salud:
    # Solo indica que la API responde. La revisión de la base llega con los modelos
    return Salud(estado="ok", servicio="ReservaYa")
