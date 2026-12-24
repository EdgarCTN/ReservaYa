import { useQuery } from '@tanstack/react-query'
import { ErrorApi, pedir } from './cliente'

export type Rol = 'cliente' | 'dueno' | 'admin'

export type Usuario = {
  id: number
  nombre: string
  correo: string
  rol: Rol
  dueno_aprobado: boolean
}

type Credenciales = { correo: string; clave: string }
type Registro = Credenciales & { nombre: string; quiere_publicar: boolean }
type Mensaje = { mensaje: string }

export const entrar = (datos: Credenciales) => pedir<Usuario>('/auth/login', datos)
export const registrar = (datos: Registro) => pedir<Usuario>('/auth/registro', datos)
export const salir = () => pedir<void>('/auth/logout', undefined, 'POST')
export const recuperar = (correo: string) => pedir<Mensaje>('/auth/recuperar', { correo })
export const restablecer = (token: string, clave: string) =>
  pedir<Mensaje>('/auth/restablecer', { token, clave })

export const CLAVE_SESION = ['yo']

// null significa visitante. Cualquier otro fallo se trata como error, no como sesión cerrada
async function consultarSesion(): Promise<Usuario | null> {
  try {
    return await pedir<Usuario>('/auth/yo')
  } catch (error) {
    if (error instanceof ErrorApi && error.estado === 401) return null
    throw error
  }
}

export function useSesion() {
  return useQuery({ queryKey: CLAVE_SESION, queryFn: consultarSesion, retry: 1 })
}
