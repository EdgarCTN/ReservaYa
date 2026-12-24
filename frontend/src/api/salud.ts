export type Salud = { estado: string; servicio: string }

export async function consultarSalud(): Promise<Salud> {
  const respuesta = await fetch('/api/salud')
  // fetch no lanza error con un 500, hay que revisarlo a mano
  if (!respuesta.ok) throw new Error(`Error ${respuesta.status}`)
  return respuesta.json()
}
