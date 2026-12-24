export class ErrorApi extends Error {
  estado: number

  constructor(estado: number, mensaje: string) {
    super(mensaje)
    this.estado = estado
  }
}

export async function pedir<T>(ruta: string, cuerpo?: unknown, metodo?: 'POST' | 'PUT' | 'DELETE'): Promise<T> {
  // Con FormData el navegador pone solo el Content-Type, con su separador
  const esArchivo = cuerpo instanceof FormData
  let respuesta: Response
  try {
    respuesta = await fetch(`/api${ruta}`, {
      method: metodo ?? (cuerpo ? 'POST' : 'GET'),
      headers: cuerpo && !esArchivo ? { 'Content-Type': 'application/json' } : undefined,
      body: esArchivo ? cuerpo : cuerpo ? JSON.stringify(cuerpo) : undefined,
    })
  } catch {
    throw new ErrorApi(0, 'No hay conexión con el servidor. Inténtalo de nuevo.')
  }
  if (respuesta.status === 204) return undefined as T

  const datos = await respuesta.json().catch(() => null)
  if (!respuesta.ok) {
    // En los errores de validación "detail" es una lista técnica, no sirve mostrarla
    const mensaje =
      typeof datos?.detail === 'string'
        ? datos.detail
        : respuesta.status === 422
          ? 'Revisa los datos del formulario.'
          : 'Algo falló en el servidor. Inténtalo de nuevo.'
    throw new ErrorApi(respuesta.status, mensaje)
  }
  return datos as T
}
