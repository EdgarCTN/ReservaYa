import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useSesion } from '../api/auth'
import { verEspacio } from '../api/espacios'
import { disponibilidad, reservar } from '../api/reservas'
import { AvisoError, Entrada, Esqueleto } from '../componentes/Base'
import Opiniones from '../componentes/espacio/Opiniones'
import { Pagina } from '../componentes/Formulario'
import { CONTENEDOR, ESTILO_BOTON, ESTILO_TARJETA } from '../componentes/estilos'
import Marca from '../componentes/Marca'
import Pasos from '../componentes/Pasos'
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
    return <Pagina titulo="Espacio"><AvisoError>{espacio.error.message}</AvisoError></Pagina>
  }
  if (!espacio.data) {
    return (
      <Pagina titulo="Espacio" ancho="amplio">
        <Esqueleto className="mb-4 aspect-video max-h-80 w-full" />
        <p aria-busy="true" className="text-suave">Cargando</p>
      </Pagina>
    )
  }
  const datos = espacio.data
  // Se calcula con las horas libres del día, que ya traen las franjas aplicadas
  const desde = horas.length ? horas.reduce((a, b) => (Number(b.precio) < Number(a.precio) ? b : a)).precio : null
  const variasFotos = datos.fotos.length > 1

  return (
    <main className={`${CONTENEDOR} py-6 lg:py-8`}>
      {datos.fotos.length > 0 ? (
        <div
          role="group"
          aria-label="Galería"
          tabIndex={variasFotos ? 0 : undefined}
          className="flex snap-x snap-mandatory gap-3 overflow-x-auto rounded-tarjeta"
        >
          {datos.fotos.map((foto, i) => (
            <img key={foto.id} src={foto.url} alt={`Foto ${i + 1} de ${datos.nombre}`}
              className={`aspect-4/3 shrink-0 snap-start rounded-tarjeta object-cover lg:h-96 ${variasFotos ? 'w-[85%] sm:w-[60%] lg:w-auto' : 'w-full lg:aspect-auto'}`} />
          ))}
        </div>
      ) : (
        <div className="flex h-40 flex-col items-center justify-center gap-1 rounded-tarjeta bg-cancha-suave text-cancha lg:h-56">
          <Marca />
          <span className="text-sm">Sin fotos</span>
        </div>
      )}

      <div className="mt-6 grid items-start gap-8 lg:grid-cols-[1fr_24rem] lg:grid-rows-[auto_1fr]">
        <div className="space-y-4">
          <h1 className="text-3xl font-bold tracking-tight break-words sm:text-4xl">{datos.nombre}</h1>
          <p className="text-suave">{datos.distrito}, {datos.direccion}. Hasta {datos.capacidad} personas.</p>
          <p className="max-w-prose break-words">{datos.descripcion}</p>
          {datos.servicios.length > 0 && (
            <p className="border-t border-borde pt-4">Servicios: {datos.servicios.join(', ')}</p>
          )}
          {datos.normas && (
            <p className="border-t border-borde pt-4 break-words">Normas: {datos.normas}</p>
          )}
        </div>

        <section aria-labelledby="titulo-reserva"
          className={`${ESTILO_TARJETA} space-y-4 p-4 lg:sticky lg:top-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto lg:shadow-flotante`}>
          <Pasos actual={0} />
          <h2 id="titulo-reserva" className="text-xl font-bold">Horas libres</h2>
          <Entrada etiqueta="Fecha de la reserva" name="fecha" type="date" value={fecha}
            min={hoyEnLima()} max={sumarDias(hoyEnLima(), 90)}
            onChange={(e) => {
              setMarcado(null)
              reserva.reset()
              setParametros({ fecha: e.target.value }, { replace: true })
            }} />
          {libres.isPending && <p aria-busy="true" className="text-suave">Cargando horas</p>}
          {libres.isError && <AvisoError>{libres.error.message}</AvisoError>}
          {libres.data && horas.length === 0 && <p>No quedan horas libres ese día.</p>}
          <div className="grid grid-cols-3 gap-2 p-1 lg:max-h-[max(9rem,calc(100vh-36rem))] lg:grid-cols-4 lg:overflow-y-auto">
            {horas.map(({ hora, precio }) => {
              const activa = !!seleccion && hora >= seleccion.desde && hora < seleccion.hasta
              return (
                <button key={hora} type="button" aria-pressed={activa}
                  className={`min-h-14 rounded-control border-2 px-2 py-2 ${activa ? 'border-cancha-oscura bg-cancha text-white' : 'border-borde-campo bg-superficie hover:border-cancha hover:bg-cancha-suave'}`}
                  onClick={() => {
                    reserva.reset()
                    setMarcado(elegir(seleccion, hora))
                  }}>
                  <span className="block text-lg leading-tight font-bold">{textoHora(hora)}</span>
                  <span className="text-sm">S/ {precio}</span>
                </button>
              )
            })}
          </div>
          <div className="text-sm text-suave">
            <h3 className="font-bold text-tinta">Cancelación</h3>
            <p>
              Devolución del 100% con 48 horas o más de anticipación, 50% entre 24 y 48 horas, y
              nada con menos de 24 horas. Es del 100% si tu comprobante sigue en revisión o cancela el dueño.
            </p>
            <p className="mt-1">Después de reservar tienes 15 minutos para subir tu comprobante.</p>
          </div>

          {/* En celular es una barra fija abajo. Es el mismo bloque, así no se repite el botón */}
          <div className="barra-reserva space-y-2 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-20 max-lg:border-t max-lg:border-borde max-lg:bg-superficie max-lg:px-4 max-lg:pt-3 max-lg:pb-[calc(0.75rem+env(safe-area-inset-bottom))] max-lg:shadow-flotante lg:border-t lg:border-borde lg:pt-4">
            {reserva.error && <AvisoError>{reserva.error.message}</AvisoError>}
            {seleccion ? (
              <p className="font-bold">
                De {textoHora(seleccion.desde)} a {textoHora(seleccion.hasta)}. Total: S/{' '}
                {total.toFixed(2)}
              </p>
            ) : (
              <p className="text-suave">
                Elige tus horas{desde && `. Desde S/ ${desde} por hora`}
              </p>
            )}
            {sesion.data === null && (
              <Link to="/entrar" state={{ desde: `/espacios/${id}?fecha=${fecha}` }}
                className={`${ESTILO_BOTON} w-full`}>
                Inicia sesión para reservar
              </Link>
            )}
            {sesion.data && sesion.data.rol !== 'cliente' && (
              <p>Para reservar necesitas una cuenta de cliente.</p>
            )}
            {sesion.data?.rol === 'cliente' && (
              <button type="button" className={`${ESTILO_BOTON} w-full`}
                disabled={!seleccion || reserva.isPending}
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
          </div>
        </section>

        <div className="lg:col-start-1">
          <Opiniones espacio={id} />
        </div>
      </div>
    </main>
  )
}
