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
}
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
