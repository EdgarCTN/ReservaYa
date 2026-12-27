import { useQuery } from '@tanstack/react-query'
import { verOpiniones } from '../../api/panel'

export default function Opiniones({ espacio }: { espacio: number }) {
  const datos = useQuery({ queryKey: ['opiniones', espacio], queryFn: () => verOpiniones(espacio) })
  // Si fallan no se interrumpe la reserva, que es lo principal de la ficha
  if (!datos.data) return null

  return (
    <section className="space-y-3 border-t border-borde pt-6">
      <h2 className="text-xl font-bold">Opiniones</h2>
      <p>
        {datos.data.total
          ? `${datos.data.promedio} de 5 (${datos.data.total} en total)`
          : 'Todavía no hay opiniones.'}
      </p>
      <ul className="divide-y divide-borde">
        {datos.data.opiniones.map((o, i) => (
          <li key={i} className="py-3">
            <p className="font-bold">{o.autor}: {o.puntuacion} de 5</p>
            {o.comentario && <p className="break-words">{o.comentario}</p>}
          </li>
        ))}
      </ul>
    </section>
  )
}
