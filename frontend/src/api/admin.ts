import type { Usuario } from './auth'
import { pedir } from './cliente'
import type { CampoAtributo, Resumen } from './espacios'
import type { Reclamo } from './panel'

export type UsuarioAdmin = Usuario & { activo: boolean }
export type CategoriaDatos = {
  nombre: string
  slug: string
  esquema_atributos: Record<string, CampoAtributo>
  activa: boolean
}
export type CategoriaAdmin = CategoriaDatos & { id: number }
export type ReclamoAdmin = Reclamo & { usuario: string; correo: string }

export const usuarios = (filtros: string) => pedir<UsuarioAdmin[]>(`/admin/usuarios?${filtros}`)
export const aprobarDueno = (id: number, aprobado: boolean) =>
  pedir<UsuarioAdmin>(`/admin/usuarios/${id}/aprobacion`, { aprobado }, 'PUT')
export const activarUsuario = (id: number, activo: boolean) =>
  pedir<UsuarioAdmin>(`/admin/usuarios/${id}/activo`, { activo }, 'PUT')

export const espacios = (estado: string) =>
  pedir<Resumen[]>(`/admin/espacios${estado ? `?estado=${estado}` : ''}`)
export const aprobarEspacio = (id: number) =>
  pedir(`/admin/espacios/${id}/aprobar`, undefined, 'POST')
export const rechazarEspacio = (id: number, motivo: string) =>
  pedir(`/admin/espacios/${id}/rechazar`, { motivo })

export const categorias = () => pedir<CategoriaAdmin[]>('/admin/categorias')
export const guardarCategoria = (datos: CategoriaDatos, id?: number) =>
  id
    ? pedir<CategoriaAdmin>(`/categorias/${id}`, datos, 'PUT')
    : pedir<CategoriaAdmin>('/categorias', datos)

export const reclamos = (abiertos: boolean) =>
  pedir<ReclamoAdmin[]>(`/admin/reclamos?abiertos=${abiertos}`)
export const resolverReclamo = (id: number, respuesta: string) =>
  pedir(`/admin/reclamos/${id}/resolver`, { respuesta })
