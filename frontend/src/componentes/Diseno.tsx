import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router'
import { CLAVE_SESION, salir, useSesion } from '../api/auth'

export default function Diseno() {
  const sesion = useSesion()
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
    <>
      <header className="border-b border-tinta/20">
        <nav className="mx-auto flex max-w-2xl flex-wrap items-center gap-4 px-6 py-4">
          <Link to="/" className="mr-auto text-lg font-bold text-cancha">
            ReservaYa
          </Link>
          <Link to="/buscar">Buscar</Link>
          {sesion.data === null && (
            <>
              <Link to="/entrar">Iniciar sesión</Link>
              <Link to="/registro">Crear cuenta</Link>
            </>
          )}
          {sesion.data && (
            <>
              {sesion.data.rol === 'cliente' && <Link to="/mis-reservas">Mis reservas</Link>}
              {sesion.data.rol === 'dueno' && <Link to="/mis-espacios">Mis espacios</Link>}
              {sesion.data.rol === 'dueno' && <Link to="/reservas-recibidas">Reservas</Link>}
              {sesion.data.rol === 'dueno' && <Link to="/calendario">Calendario</Link>}
              {sesion.data.rol === 'dueno' && <Link to="/reportes">Reportes</Link>}
              {sesion.data.rol === 'admin' && <Link to="/admin">Administración</Link>}
              <Link to="/cuenta">Mi cuenta</Link>
              <button type="button" onClick={() => cierre.mutate()} disabled={cierre.isPending}>
                Cerrar sesión
              </button>
            </>
          )}
        </nav>
        {cierre.isError && (
          <p role="alert" className="mx-auto max-w-2xl px-6 pb-3 text-aviso">
            No se pudo cerrar la sesión. {cierre.error.message}
          </p>
        )}
      </header>
      <Outlet />
    </>
  )
}
