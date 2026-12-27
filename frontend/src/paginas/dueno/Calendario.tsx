import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { verCalendario, type Evento } from '../../api/panel'
import { AvisoError, Cargando } from '../../componentes/Base'
import { ESTILO_BOTON_SECUNDARIO, ESTILO_TARJETA } from '../../componentes/estilos'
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
    <Pagina titulo="Calendario" ancho="amplio">
      <div className="max-w-sm">
        <FiltroEspacio valor={espacio} alCambiar={setEspacio} />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={ESTILO_BOTON_SECUNDARIO} onClick={() => setLunes(sumarDias(lunes, -7))}>
          Semana anterior
        </button>
        <button type="button" className={ESTILO_BOTON_SECUNDARIO}
          onClick={() => setLunes(lunesDe(hoyEnLima()))}>
          Esta semana
        </button>
        <button type="button" className={ESTILO_BOTON_SECUNDARIO} onClick={() => setLunes(sumarDias(lunes, 7))}>
          Semana siguiente
        </button>
      </div>
      {eventos.isPending && <Cargando />}
      {eventos.isError && <div className="mt-4"><AvisoError>{eventos.error.message}</AvisoError></div>}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {eventos.data &&
          Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i)).map((dia) => {
            const lista = delDia(eventos.data, dia)
            return (
              <section key={dia} aria-label={nombreDia(dia)}
                className={`${ESTILO_TARJETA} p-4 ${dia === hoyEnLima() ? 'border-t-4 border-t-cancha' : ''}`}>
                <h2 className="mb-2 font-bold first-letter:uppercase">{nombreDia(dia)}</h2>
                {lista.length === 0 && <p className="text-suave">Sin actividad</p>}
                <ul className="space-y-2">
                  {lista.map((e) => (
                    <li key={`${e.tipo}-${e.id}`}
                      className={`border-l-4 pl-3 break-words ${e.tipo === 'bloqueo' ? 'border-aviso' : 'border-cancha'}`}>
                      {e.tipo === 'bloqueo' && <span className="block text-sm font-bold text-aviso">Bloqueo</span>}
                      {horaEnLima(e.inicio)} a {horaEnLima(e.fin)}, {e.espacio}: {e.titulo}
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
      </div>
    </Pagina>
  )
}
