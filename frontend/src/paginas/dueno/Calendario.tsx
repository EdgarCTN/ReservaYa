import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { verCalendario, type Evento } from '../../api/panel'
import FiltroEspacio from '../../componentes/espacio/FiltroEspacio'
import { Pagina } from '../../componentes/Formulario'
import { horaEnLima, hoyEnLima, lunesDe, nombreDia, sumarDias } from '../../horaLima'

// Un bloqueo puede durar varios días: aparece en cada día que toca
function delDia(eventos: Evento[], dia: string) {
  const desde = Date.parse(`${dia}T00:00:00-05:00`)
  const hasta = desde + 86_400_000
  return eventos.filter((e) => Date.parse(e.inicio) < hasta && Date.parse(e.fin) > desde)
}

export default function Calendario() {
  const [lunes, setLunes] = useState(() => lunesDe(hoyEnLima()))
  const [espacio, setEspacio] = useState('')
  const domingo = sumarDias(lunes, 6)
  const eventos = useQuery({
    queryKey: ['calendario', lunes, espacio],
    queryFn: () => verCalendario(lunes, domingo, espacio),
  })

  return (
    <Pagina titulo="Calendario">
      <FiltroEspacio valor={espacio} alCambiar={setEspacio} />
      <div className="mt-4 flex flex-wrap gap-4">
        <button type="button" className="underline" onClick={() => setLunes(sumarDias(lunes, -7))}>
          Semana anterior
        </button>
        <button type="button" className="underline"
          onClick={() => setLunes(lunesDe(hoyEnLima()))}>
          Esta semana
        </button>
        <button type="button" className="underline" onClick={() => setLunes(sumarDias(lunes, 7))}>
          Semana siguiente
        </button>
      </div>
      {eventos.isPending && <p className="mt-4">Cargando</p>}
      {eventos.isError && <p role="alert" className="mt-4 text-aviso">{eventos.error.message}</p>}
      {eventos.data &&
        Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i)).map((dia) => {
          const lista = delDia(eventos.data, dia)
          return (
            <section key={dia} aria-label={nombreDia(dia)} className="mt-5">
              <h2 className="font-bold first-letter:uppercase">{nombreDia(dia)}</h2>
              {lista.length === 0 && <p className="text-tinta/70">Sin actividad</p>}
              <ul className="space-y-1">
                {lista.map((e) => (
                  <li key={`${e.tipo}-${e.id}`}
                    className={`border-l-4 pl-3 ${e.tipo === 'bloqueo' ? 'border-aviso' : 'border-cancha'}`}>
                    {horaEnLima(e.inicio)} a {horaEnLima(e.fin)}, {e.espacio}: {e.titulo}
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
    </Pagina>
  )
}
