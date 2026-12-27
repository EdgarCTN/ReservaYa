import { hoyEnLima } from '../horaLima'

export function parametrosDeBusqueda(datos: FormData) {
  const parametros = new URLSearchParams()
  for (const [clave, valor] of datos) if (valor) parametros.set(clave, String(valor))
  // La API necesita fecha para buscar por hora
  if (parametros.has('hora') && !parametros.has('fecha')) parametros.set('fecha', hoyEnLima())
  if (!parametros.has('hora')) parametros.delete('duracion')
  return parametros
}
