import { Link } from 'react-router'
import type { Resultado } from '../api/reservas'
import { ESTILO_TARJETA } from './estilos'
import Marca from './Marca'

export default function TarjetaEspacio({ espacio, fecha }: { espacio: Resultado; fecha: string | null }) {
  return (
    <li className={`${ESTILO_TARJETA} relative flex flex-col overflow-hidden hover:border-cancha has-focus-visible:outline-3 has-focus-visible:outline-cancha`}>
      {espacio.foto ? (
        <img src={espacio.foto} alt="" loading="lazy" className="aspect-4/3 w-full object-cover" />
      ) : (
        <div className="flex aspect-4/3 flex-col items-center justify-center gap-1 bg-cancha-suave text-cancha">
          <Marca />
          <span className="text-sm">Sin foto</span>
        </div>
      )}
      <div className="flex flex-1 flex-col gap-1 p-4">
        {/* El enlace se estira sobre la tarjeta: toda se puede pulsar y hay un solo enlace */}
        <Link
          to={`/espacios/${espacio.id}${fecha ? `?fecha=${fecha}` : ''}`}
          className="text-lg leading-snug font-bold break-words after:absolute after:inset-0 focus-visible:outline-none"
        >
          {espacio.nombre}
        </Link>
        <p className="text-suave">{espacio.distrito}, hasta {espacio.capacidad} personas</p>
        <p className="mt-auto pt-2 text-lg font-bold text-cancha-oscura">
          {espacio.precio_total
            ? `S/ ${espacio.precio_total} por el horario elegido`
            : `S/ ${espacio.precio_hora} por hora`}
        </p>
      </div>
    </li>
  )
}
