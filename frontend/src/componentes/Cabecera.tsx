import { useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { useSesion, type Rol } from '../api/auth'
import Marca from './Marca'
import { CONTENEDOR, ESTILO_BOTON_SECUNDARIO } from './estilos'

const ENLACES_POR_ROL: Record<Rol, [string, string][]> = {
  cliente: [['/mis-reservas', 'Mis reservas']],
  dueno: [
    ['/mis-espacios', 'Mis espacios'],
    ['/reservas-recibidas', 'Reservas'],
    ['/calendario', 'Calendario'],
    ['/reportes', 'Reportes'],
  ],
  admin: [['/admin', 'Administración']],
}

// La sección actual se marca con una línea, como las de una cancha
const ENLACE =
  'flex min-h-11 items-center border-l-4 border-transparent px-3 text-suave hover:text-tinta aria-[current=page]:border-cancha aria-[current=page]:font-bold aria-[current=page]:text-tinta lg:min-h-16 lg:border-l-0 lg:border-y-4 lg:px-2.5 lg:aria-[current=page]:border-t-transparent'

type Props = { cerrar: () => void; cerrando: boolean }

export default function Cabecera({ cerrar, cerrando }: Props) {
  const sesion = useSesion()
  const { pathname } = useLocation()
  // El menú queda abierto solo en la página donde se abrió
  const [abiertoEn, setAbiertoEn] = useState<string | null>(null)
  const abierto = abiertoEn === pathname
  const boton = useRef<HTMLButtonElement>(null)

  const enlace = (ruta: string, texto: string) => (
    <NavLink key={ruta} to={ruta} className={ENLACE}>
      {texto}
    </NavLink>
  )

  return (
    <header
      className="border-b border-borde bg-superficie"
      onKeyDown={(evento) => {
        if (evento.key !== 'Escape' || !abierto) return
        setAbiertoEn(null)
        // El foco vuelve al botón para no perderse dentro del menú oculto
        boton.current?.focus()
      }}
    >
      <nav
        aria-label="Principal"
        className={`${CONTENEDOR} flex flex-wrap items-center justify-between lg:flex-nowrap`}
      >
        <Link to="/" className="flex min-h-16 items-center gap-2 text-xl font-bold text-cancha">
          <Marca />
          ReservaYa
        </Link>
        <button
          ref={boton}
          type="button"
          aria-expanded={abierto}
          aria-controls="menu-principal"
          onClick={() => setAbiertoEn(abierto ? null : pathname)}
          className={`${ESTILO_BOTON_SECUNDARIO} lg:hidden`}
        >
          <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5" stroke="currentColor" strokeWidth="2">
            <path d={abierto ? 'M5 5l10 10M15 5L5 15' : 'M3 6h14M3 10h14M3 14h14'} />
          </svg>
          Menú
        </button>
        <div
          id="menu-principal"
          onClick={() => setAbiertoEn(null)}
          className={`${abierto ? 'flex' : 'hidden'} w-full flex-col border-t border-borde py-2 lg:flex lg:w-auto lg:flex-row lg:items-center lg:gap-2 lg:border-0 lg:py-0`}
        >
          {enlace('/buscar', 'Buscar')}
          {sesion.data === null && (
            <>
              {enlace('/entrar', 'Iniciar sesión')}
              {enlace('/registro', 'Crear cuenta')}
            </>
          )}
          {sesion.data && (
            <>
              {ENLACES_POR_ROL[sesion.data.rol].map(([ruta, texto]) => enlace(ruta, texto))}
              {enlace('/cuenta', 'Mi cuenta')}
              <button
                type="button"
                onClick={cerrar}
                disabled={cerrando}
                className={`${ESTILO_BOTON_SECUNDARIO} mt-2 lg:mt-0 lg:ml-2`}
              >
                Cerrar sesión
              </button>
            </>
          )}
        </div>
      </nav>
    </header>
  )
}
