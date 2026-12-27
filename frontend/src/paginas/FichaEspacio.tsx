import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useSesion } from '../api/auth'
import { verEspacio } from '../api/espacios'
import { disponibilidad, reservar } from '../api/reservas'
import { CONTROL } from '../componentes/espacio/estilos'
import Opiniones from '../componentes/espacio/Opiniones'
import { Pagina } from '../componentes/Formulario'
import { ESTILO_BOTON } from '../componentes/estilos'
import { hoyEnLima, sumarDias, textoHora } from '../horaLima'

type Seleccion = { desde: number; hasta: number } | null

/** Solo se eligen horas seguidas: una hora suelta empieza una selección nueva. */
function elegir(actual: Seleccion, hora: number): Seleccion {
  if (actual?.hasta === hora) return { ...actual, hasta: hora + 1 }
  if (actual?.desde === hora + 1) return { ...actual, desde: hora }
  if (actual?.desde === hora && actual.hasta === hora + 1) return null
  return { desde: hora, hasta: hora + 1 }
}

export default function FichaEspacio() {
  const id = Number(useParams().id)
  const [parametros, setParametros] = useSearchParams()
  const fecha = parametros.get('fecha') || hoyEnLima()
  const [marcado, setMarcado] = useState<Seleccion>(null)
  const sesion = useSesion()
  const consultas = useQueryClient()
  const navegar = useNavigate()

  const espacio = useQuery({ queryKey: ['espacio', id], queryFn: () => verEspacio(id) })
  const libres = useQuery({
    queryKey: ['disponibilidad', id, fecha],
    queryFn: () => disponibilidad(id, fecha),
    refetchInterval: 60_000,
  })
  const horas = libres.data?.horas ?? []
  const elegidas = horas.filter((h) => marcado && h.hora >= marcado.desde && h.hora < marcado.hasta)
  // Si alguien tomó una de las horas marcadas, la selección se descarta
  const seleccion =
    marcado && elegidas.length === marcado.hasta - marcado.desde ? marcado : null
  // Es solo informativo, el precio que vale lo calcula el servidor
  const total = elegidas.reduce((suma, h) => suma + Number(h.precio), 0)

  const reserva = useMutation({
    mutationFn: reservar,
    onSuccess: async () => {
      consultas.removeQueries({ queryKey: ['mis-reservas'] })
      await navegar('/mis-reservas')
    },
    onSettled: () => consultas.invalidateQueries({ queryKey: ['disponibilidad', id] }),
  })

  if (espacio.isError) {
    return <Pagina titulo="Espacio"><p role="alert">{espacio.error.message}</p></Pagina>
  }
  if (!espacio.data) return <Pagina titulo="Espacio"><p>Cargando</p></Pagina>
  const datos = espacio.data

  return (
    <Pagina titulo={datos.nombre}>
      <div className="space-y-3">
        {datos.fotos.map((foto, i) => (
          <img key={foto.id} src={foto.url} alt={`Foto ${i + 1} de ${datos.nombre}`}
            className="aspect-video w-full rounded-md object-cover" />
        ))}
        <p>{datos.distrito}, {datos.direccion}. Hasta {datos.capacidad} personas.</p>
        <p>{datos.descripcion}</p>
        {datos.servicios.length > 0 && <p>Servicios: {datos.servicios.join(', ')}</p>}
        {datos.normas && <p>Normas: {datos.normas}</p>}
      </div>

      <section className="mt-8 space-y-4">
        <h2 className="text-xl font-bold">Horas libres</h2>
        <label className="block">
          <span className="mb-1 block font-bold">Fecha de la reserva</span>
          <input type="date" className={CONTROL} value={fecha} min={hoyEnLima()}
            max={sumarDias(hoyEnLima(), 90)}
            onChange={(e) => {
              setMarcado(null)
              reserva.reset()
              setParametros({ fecha: e.target.value }, { replace: true })
            }} />
        </label>
        {libres.isPending && <p>Cargando horas</p>}
        {libres.isError && <p role="alert" className="text-aviso">{libres.error.message}</p>}
        {libres.data && horas.length === 0 && <p>No quedan horas libres ese día.</p>}
        <div className="grid grid-cols-3 gap-2">
          {horas.map(({ hora, precio }) => {
            const activa = !!seleccion && hora >= seleccion.desde && hora < seleccion.hasta
            return (
              <button key={hora} type="button" aria-pressed={activa}
                className={`rounded-md border border-cancha px-2 py-2 ${activa ? 'bg-cancha text-white' : 'bg-white'}`}
                onClick={() => {
                  reserva.reset()
                  setMarcado(elegir(seleccion, hora))
                }}>
                <span className="block font-bold">{textoHora(hora)}</span>
                <span className="text-sm">S/ {precio}</span>
              </button>
            )
          })}
        </div>
        {reserva.error && <p role="alert" className="text-aviso">{reserva.error.message}</p>}
        {seleccion && (
          <p>
            De {textoHora(seleccion.desde)} a {textoHora(seleccion.hasta)}. Total: S/{' '}
            {total.toFixed(2)}
          </p>
        )}
        {sesion.data === null && (
          <Link to="/entrar" state={{ desde: `/espacios/${id}?fecha=${fecha}` }}
            className="underline">
            Inicia sesión para reservar
          </Link>
        )}
        {sesion.data && sesion.data.rol !== 'cliente' && (
          <p>Para reservar necesitas una cuenta de cliente.</p>
        )}
        {sesion.data?.rol === 'cliente' && (
          <button type="button" className={ESTILO_BOTON} disabled={!seleccion || reserva.isPending}
            onClick={() =>
              reserva.mutate({
                espacio_id: id,
                fecha,
                hora_inicio: seleccion!.desde,
                hora_fin: seleccion!.hasta,
              })
            }>
            Reservar
          </button>
        )}
      </section>
      <Opiniones espacio={id} />
    </Pagina>
  )
}
