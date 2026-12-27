import { NavLink, Outlet } from 'react-router'
import { Pagina } from '../../componentes/Formulario'

const SECCIONES = [
  ['usuarios', 'Usuarios'],
  ['espacios', 'Espacios'],
  ['categorias', 'Categorías'],
  ['reclamos', 'Reclamos'],
]

export default function Admin() {
  return (
    <Pagina titulo="Administración" ancho="medio">
      <nav aria-label="Secciones" className="mb-6 flex flex-wrap gap-x-1 border-b border-borde">
        {SECCIONES.map(([ruta, nombre]) => (
          <NavLink key={ruta} to={ruta}
            className="flex min-h-11 items-center border-b-4 border-transparent px-3 text-suave aria-[current=page]:border-cancha aria-[current=page]:font-bold aria-[current=page]:text-tinta">
            {nombre}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </Pagina>
  )
}
