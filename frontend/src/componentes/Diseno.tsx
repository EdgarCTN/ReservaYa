import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { CLAVE_SESION, salir } from '../api/auth'
import { AvisoError } from './Base'
import Cabecera from './Cabecera'
import { CONTENEDOR } from './estilos'
import Pie from './Pie'

export default function Diseno() {
  const consultas = useQueryClient()
  const navegar = useNavigate()
  const { pathname } = useLocation()
  const cierre = useMutation({ mutationFn: salir, onSuccess: () => navegar('/') })
  const { isSuccess: sesionCerrada, reset } = cierre

  // El usuario se borra recién cuando ya estamos en el inicio. React Router cambia de
  // página con baja prioridad, y si se borra antes la ruta protegida redirige a /entrar
  useEffect(() => {
    if (!sesionCerrada || pathname !== '/') return
    reset()
    consultas.cancelQueries({ queryKey: CLAVE_SESION }).then(() => {
      consultas.setQueryData(CLAVE_SESION, null)
      // Nada de la cuenta anterior debe quedar en memoria
      consultas.removeQueries({ predicate: (c) => c.queryKey[0] !== CLAVE_SESION[0] })
    })
  }, [sesionCerrada, pathname, reset, consultas])

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-30 focus:rounded-control focus:bg-superficie focus:px-4 focus:py-3 focus:shadow-flotante"
      >
        Saltar al contenido
      </a>
      <Cabecera cerrar={() => cierre.mutate()} cerrando={cierre.isPending} />
      {cierre.isError && (
        <div className={`${CONTENEDOR} pt-3`}>
          <AvisoError>No se pudo cerrar la sesión. {cierre.error.message}</AvisoError>
        </div>
      )}
      <div id="contenido" tabIndex={-1} className="flex-1 focus:outline-none">
        <Outlet />
      </div>
      <Pie />
    </div>
  )
}
