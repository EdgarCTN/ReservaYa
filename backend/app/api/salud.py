from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter(tags=["salud"])


class Salud(BaseModel):
    estado: str
    servicio: str


@router.get("/salud", response_model=Salud)
def salud() -> Salud:
    # Solo indica que la API responde, sin consultar la base
    return Salud(estado="ok", servicio="ReservaYa")
