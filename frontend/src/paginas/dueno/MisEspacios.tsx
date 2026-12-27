import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useSesion } from '../../api/auth'
import { misEspacios, NOMBRE_ESTADO } from '../../api/espacios'
import { AvisoError, Cargando, EstadoVacio, Etiqueta } from '../../componentes/Base'
import { Pagina } from '../../componentes/Formulario'
import { ESTILO_BOTON, ESTILO_TARJETA } from '../../componentes/estilos'

const ORDEN = { rechazado: 0, pendiente: 1, aprobado: 2 }
const TONOS = { rechazado: 'mal', pendiente: 'pendiente', aprobado: 'bien' } as const

export default function MisEspacios() {
  const aprobado = useSesion().data?.dueno_aprobado
  const espacios = useQuery({ queryKey: ['mis-espacios'], queryFn: misEspacios })

  return (
    <Pagina titulo="Mis espacios" ancho="amplio">
      {aprobado ? (
        <Link to="nuevo" className={ESTILO_BOTON}>
          Publicar un espacio
        </Link>
      ) : (
        <p className="rounded-control bg-ambar-suave px-4 py-3 text-ambar">
          Podrás publicar cuando un administrador apruebe tu cuenta de dueño.
        </p>
      )}
      {espacios.isPending && <Cargando />}
      {espacios.isError && <div className="mt-6"><AvisoError>{espacios.error.message}</AvisoError></div>}
      {espacios.data?.length === 0 && (
        <div className="mt-6"><EstadoVacio titulo="Todavía no tienes espacios." /></div>
      )}
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* Primero lo que necesita atención */}
        {[...(espacios.data ?? [])].sort((a, b) => ORDEN[a.estado] - ORDEN[b.estado]).map((e) => (
          <li key={e.id} className={`${ESTILO_TARJETA} relative flex flex-col items-start gap-2 p-4 hover:border-cancha`}>
            <Etiqueta tono={TONOS[e.estado]}>{NOMBRE_ESTADO[e.estado]}</Etiqueta>
            <Link to={String(e.id)} className="text-lg font-bold break-words after:absolute after:inset-0">
              {e.nombre}
            </Link>
            <p className="text-suave">{e.distrito}, S/ {e.precio_hora} por hora</p>
          </li>
        ))}
      </ul>
    </Pagina>
  )
}
