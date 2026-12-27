import { pedir } from './cliente'

export type Resultado = {
  id: number
  nombre: string
  distrito: string
  capacidad: number
  precio_hora: string
  foto: string | null
  precio_total: string | null
}
export type Pagina = { total: number; por_pagina: number; resultados: Resultado[] }
export type HoraLibre = { hora: number; precio: string }
export type EstadoReserva =
  | 'pendiente_pago'
  | 'en_revision'
  | 'confirmada'
  | 'rechazada'
  | 'cancelada'
  | 'vencida'
export type Reserva = {
  id: number
  espacio_id: number
  espacio: string
  inicio: string
  fin: string
  estado: EstadoReserva
  precio_total: string
  vence_en: string | null
  presencial: boolean
  tiene_comprobante: boolean
  motivo_rechazo: string | null
  monto_reembolso: string | null
  reembolso_si_cancela: string | null
  puede_reprogramar: boolean
  datos_pago: string | null
  puede_calificar: boolean
  puntuacion: number | null
}
export type ReservaDueno = Reserva & {
  cliente: string
  metodo: string | null
  numero_operacion: string | null
}
export type NuevoHorario = { fecha: string; hora_inicio: number; hora_fin: number }
export type Pedido = {
  espacio_id: number
  fecha: string
  hora_inicio: number
  hora_fin: number
}

export const buscar = (filtros: string) => pedir<Pagina>(`/espacios?${filtros}`)
export const listarDistritos = () => pedir<string[]>('/distritos')
export const disponibilidad = (id: number, fecha: string) =>
  pedir<{ horas: HoraLibre[] }>(`/espacios/${id}/disponibilidad?fecha=${fecha}`)
export const reservar = (pedido: Pedido) => pedir<Reserva>('/reservas', pedido)
export const misReservas = () => pedir<Reserva[]>('/reservas')

export const NOMBRE_RESERVA: Record<EstadoReserva, string> = {
  pendiente_pago: 'Pendiente de pago',
  en_revision: 'Comprobante en revisión',
  confirmada: 'Confirmada',
  rechazada: 'Rechazada',
  cancelada: 'Cancelada',
  vencida: 'Vencida',
}

export const rutaComprobante = (id: number) => `/api/reservas/${id}/comprobante`
export const subirComprobante = (id: number, datos: FormData) =>
  pedir<Reserva>(`/reservas/${id}/comprobante`, datos)
export const cancelarReserva = (id: number) =>
  pedir<Reserva>(`/reservas/${id}/cancelar`, undefined, 'POST')
export const reprogramar = (id: number, horario: NuevoHorario) =>
  pedir<Reserva>(`/reservas/${id}/reprogramar`, horario)

export const reservasRecibidas = (estado: string) =>
  pedir<ReservaDueno[]>(`/dueno/reservas${estado ? `?estado=${estado}` : ''}`)
export const revisar = (id: number, accion: 'aprobar' | 'cancelar') =>
  pedir<ReservaDueno>(`/dueno/reservas/${id}/${accion}`, undefined, 'POST')
export const rechazar = (id: number, motivo: string) =>
  pedir<ReservaDueno>(`/dueno/reservas/${id}/rechazar`, { motivo })
export const reservarPresencial = (
  datos: NuevoHorario & { espacio_id: number; nombre_contacto: string },
) => pedir<ReservaDueno>('/dueno/reservas', datos)
export const verDatosPago = () => pedir<{ datos_pago: string }>('/dueno/datos-pago')
export const guardarDatosPago = (datos_pago: string) =>
  pedir<{ datos_pago: string }>('/dueno/datos-pago', { datos_pago }, 'PUT')
