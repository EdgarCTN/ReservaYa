import { Link } from 'react-router'
import { useSesion, type Rol } from '../api/auth'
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
      <dl className="space-y-3">
        {[
          ['Nombre', usuario.nombre],
          ['Correo', usuario.correo],
          ['Tipo de cuenta', NOMBRES[usuario.rol]],
        ].map(([nombre, valor]) => (
          <div key={nombre}>
            <dt className="font-bold">{nombre}</dt>
            <dd className="break-words">{valor}</dd>
          </div>
        ))}
      </dl>
      {usuario.rol === 'dueno' && !usuario.dueno_aprobado && (
        <p className="mt-6">Un administrador todavía debe aprobar tu cuenta de dueño.</p>
      )}
      <Link to="/reclamos" className="mt-6 block underline">
        Mis reclamos
      </Link>
    </Pagina>
  )
}
