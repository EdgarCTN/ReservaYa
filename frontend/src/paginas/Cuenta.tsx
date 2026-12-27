import { Link } from 'react-router'
import { useSesion, type Rol } from '../api/auth'
import { Tarjeta } from '../componentes/Base'
import { ESTILO_BOTON_SECUNDARIO } from '../componentes/estilos'
import { Pagina } from '../componentes/Formulario'

const NOMBRES: Record<Rol, string> = {
  cliente: 'Cliente',
  dueno: 'Dueño',
  admin: 'Administrador',
}

export default function Cuenta() {
  const usuario = useSesion().data
  // La ruta protegida ya garantiza que hay usuario
  if (!usuario) return null

  return (
    <Pagina titulo="Mi cuenta">
      <Tarjeta>
      <dl className="divide-y divide-borde">
        {[
          ['Nombre', usuario.nombre],
          ['Correo', usuario.correo],
          ['Tipo de cuenta', NOMBRES[usuario.rol]],
        ].map(([nombre, valor]) => (
          <div key={nombre} className="py-3 first:pt-0 last:pb-0">
            <dt className="text-sm text-suave">{nombre}</dt>
            <dd className="font-bold break-words">{valor}</dd>
          </div>
        ))}
      </dl>
      </Tarjeta>
      {usuario.rol === 'dueno' && !usuario.dueno_aprobado && (
        <p className="mt-4 rounded-control bg-ambar-suave px-4 py-3 text-ambar">Un administrador todavía debe aprobar tu cuenta de dueño.</p>
      )}
      <Link to="/reclamos" className={`${ESTILO_BOTON_SECUNDARIO} mt-6`}>
        Mis reclamos
      </Link>
    </Pagina>
  )
}
