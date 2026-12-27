import { pedir } from './cliente'
import type { Reserva } from './reservas'

export type Evento = {
  tipo: 'reserva' | 'bloqueo'
  id: number
  espacio: string
  inicio: string
  fin: string
  titulo: string
}
export type Cifras = {
  reservas: number
  horas_reservadas: number
  horas_disponibles: number
  ocupacion: number
  ingresos: string
}
export type Reporte = { total: Cifras; espacios: (Cifras & { espacio_id: number; espacio: string })[] }
export type Opiniones = {
  promedio: number | null
  total: number
  opiniones: { autor: string; puntuacion: number; comentario: string; creado_en: string }[]
}
export type Reclamo = {
  id: number
  reserva_id: number | null
  asunto: string
  mensaje: string
  respuesta: string | null
  creado_en: string
}

function consulta(desde: string, hasta: string, espacio: string) {
  const parametros = new URLSearchParams({ desde, hasta })
  if (espacio) parametros.set('espacio_id', espacio)
  return parametros.toString()
}

export const verCalendario = (desde: string, hasta: string, espacio: string) =>
  pedir<Evento[]>(`/dueno/calendario?${consulta(desde, hasta, espacio)}`)
export const verReporte = (desde: string, hasta: string, espacio: string) =>
  pedir<Reporte>(`/dueno/reportes?${consulta(desde, hasta, espacio)}`)
export const verOpiniones = (espacio: number) =>
  pedir<Opiniones>(`/espacios/${espacio}/calificaciones`)
export const calificar = (reserva: number, datos: { puntuacion: number; comentario: string }) =>
  pedir<Reserva>(`/reservas/${reserva}/calificacion`, datos)
export const misReclamos = () => pedir<Reclamo[]>('/reclamos')
export const crearReclamo = (datos: {
  asunto: string
  mensaje: string
  reserva_id: number | null
}) => pedir<Reclamo>('/reclamos', datos)
