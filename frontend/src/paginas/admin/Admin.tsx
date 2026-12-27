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
    <Pagina titulo="Administración">
      <nav aria-label="Secciones" className="mb-6 flex flex-wrap gap-4">
        {SECCIONES.map(([ruta, nombre]) => (
          <NavLink key={ruta} to={ruta}
            className={({ isActive }) => (isActive ? 'font-bold text-cancha' : 'underline')}>
            {nombre}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </Pagina>
  )
}
