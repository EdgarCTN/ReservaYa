import { pedir } from './cliente'

export type CampoAtributo = {
  tipo: 'texto' | 'numero' | 'booleano'
  obligatorio: boolean
  opciones?: string[] | null
}
export type Categoria = {
  id: number
  nombre: string
  slug: string
  esquema_atributos: Record<string, CampoAtributo>
}
export type Tramo = {
  dia_semana: number
  hora_inicio: number
  hora_fin: number
  precio_hora?: string
}
export type EspacioDatos = {
  categoria_id: number
  nombre: string
  descripcion: string
  distrito: string
  direccion: string
  capacidad: number
  precio_hora: string
  atributos: Record<string, string | number | boolean>
  servicios: string[]
  normas: string
}
export type Estado = 'pendiente' | 'aprobado' | 'rechazado'
export type Resumen = {
  id: number
  nombre: string
  distrito: string
  precio_hora: string
  estado: Estado
}
export type Foto = { id: number; url: string }
export type Espacio = EspacioDatos & {
  id: number
  estado: Estado
  motivo_rechazo: string | null
  fotos: Foto[]
  horarios: Tramo[]
  franjas: Tramo[]
}
export type Bloqueo = { id: number; inicio: string; fin: string; motivo: string }

export const NOMBRE_ESTADO: Record<Estado, string> = {
  pendiente: 'Pendiente de aprobación',
  aprobado: 'Publicado',
  rechazado: 'Rechazado',
}

export const listarCategorias = () => pedir<Categoria[]>('/categorias')
export const misEspacios = () => pedir<Resumen[]>('/mis-espacios')
export const verEspacio = (id: number) => pedir<Espacio>(`/espacios/${id}`)

export const guardarEspacio = (datos: EspacioDatos, id?: number) =>
  id
    ? pedir<Espacio>(`/espacios/${id}`, datos, 'PUT')
    : pedir<Espacio>('/espacios', datos)

export const guardarTramos = (id: number, tipo: 'horarios' | 'franjas', tramos: Tramo[]) =>
  pedir<Espacio>(`/espacios/${id}/${tipo}`, tramos, 'PUT')

export function subirFoto(id: number, archivo: File) {
  const formulario = new FormData()
  formulario.append('archivo', archivo)
  return pedir<Foto>(`/espacios/${id}/fotos`, formulario)
}
export const quitarFoto = (id: number, foto: number) =>
  pedir<void>(`/espacios/${id}/fotos/${foto}`, undefined, 'DELETE')

export const listarBloqueos = (id: number) => pedir<Bloqueo[]>(`/espacios/${id}/bloqueos`)
export const crearBloqueo = (id: number, datos: Omit<Bloqueo, 'id'>) =>
  pedir<Bloqueo>(`/espacios/${id}/bloqueos`, datos)
export const quitarBloqueo = (id: number, bloqueo: number) =>
  pedir<void>(`/espacios/${id}/bloqueos/${bloqueo}`, undefined, 'DELETE')
