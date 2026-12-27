import { Navigate, Outlet, useLocation } from 'react-router'
import { useSesion, type Rol } from '../api/auth'
import { Cargando } from './Base'
import { CONTENEDOR } from './estilos'

function Aviso({ texto }: { texto: string }) {
  return <p className={`${CONTENEDOR} py-12`}>{texto}</p>
}

// Esto solo ordena la navegación. El permiso real lo comprueba siempre la API
export function RutaProtegida({ roles }: { roles?: Rol[] }) {
  const sesion = useSesion()
  const ubicacion = useLocation()

  if (sesion.isPending) {
    return (
      <div className={CONTENEDOR}>
        <Cargando />
      </div>
    )
  }
  if (sesion.data === undefined) return <Aviso texto={sesion.error?.message ?? ''} />
  if (sesion.data === null) {
    return <Navigate to="/entrar" replace state={{ desde: ubicacion.pathname + ubicacion.search }} />
  }
  if (roles && !roles.includes(sesion.data.rol)) {
    return <Aviso texto="Tu cuenta no tiene acceso a esta página." />
  }
  return <Outlet />
}

// También hace la redirección después de entrar o registrarse
export function SoloVisitantes() {
  const sesion = useSesion()
  const ubicacion = useLocation()

  if (sesion.data) return <Navigate to={ubicacion.state?.desde ?? '/cuenta'} replace />
  return <Outlet />
}
