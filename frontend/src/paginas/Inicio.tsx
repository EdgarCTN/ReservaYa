import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router'
import { listarCategorias } from '../api/espacios'
import { listarDistritos } from '../api/reservas'
import { useSesion } from '../api/auth'
import { consultarSalud } from '../api/salud'
import { parametrosDeBusqueda } from '../componentes/busqueda'
import CamposBusqueda from '../componentes/CamposBusqueda'
import { CONTENEDOR, ESTILO_BOTON, ESTILO_TARJETA } from '../componentes/estilos'

const PASOS = [
  ['Elige el horario', 'Busca un espacio y marca el día y las horas seguidas que quieres.'],
  ['Paga en 15 minutos', 'Paga por Yape o transferencia y sube la foto del comprobante.'],
  ['Espera la confirmación', 'El dueño revisa el comprobante y confirma tu reserva.'],
]

// Una sola barra: los campos pierden su caja y se separan con una línea
const BARRA = [
  'mx-auto mt-6 grid max-w-5xl divide-y divide-borde rounded-2xl border border-borde bg-superficie text-left shadow-flotante sm:mt-10',
  'lg:grid-cols-[1fr_1fr_1fr_1fr_auto] lg:divide-x lg:divide-y-0 lg:rounded-full lg:pl-4',
  '[&>div:not(:last-child)]:px-4 [&>div:not(:last-child)]:pt-2 [&>div:focus-within]:bg-cancha-suave/50',
  'lg:[&>div:first-child]:rounded-l-full',
  '[&_label]:mb-0 [&_label]:text-sm',
  '[&_input]:border-0 [&_input]:bg-transparent [&_input]:px-0',
  '[&_select]:border-0 [&_select]:bg-transparent [&_select]:px-0',
].join(' ')

export default function Inicio() {
  const navegar = useNavigate()
  const salud = useQuery({ queryKey: ['salud'], queryFn: consultarSalud, retry: 1 })
  const categorias = useQuery({ queryKey: ['categorias'], queryFn: listarCategorias })
  const distritos = useQuery({ queryKey: ['distritos'], queryFn: listarDistritos })
  // Si la respuesta no es una lista, el inicio sigue funcionando sin las opciones
  const sesion = useSesion()
  const listaCategorias = Array.isArray(categorias.data) ? categorias.data : undefined
  const listaDistritos = Array.isArray(distritos.data) ? distritos.data : undefined

  return (
    <main>
      <div className={`${CONTENEDOR} pt-8 pb-4 text-center sm:pt-20 sm:pb-10`}>
        <h1 className="mx-auto max-w-3xl text-3xl leading-tight font-bold tracking-tight sm:text-5xl">
          Alquila canchas, salas, estudios y locales por horas
        </h1>
        <p className="mt-3 text-lg text-suave">
          Busca por distrito, fecha y hora, y reserva en línea.
        </p>
        <form
          className={BARRA}
          onSubmit={(e) => {
            e.preventDefault()
            navegar(`/buscar?${parametrosDeBusqueda(new FormData(e.currentTarget))}`)
          }}
        >
          <CamposBusqueda categorias={listaCategorias} distritos={listaDistritos} inicial={() => ''} />
          <div className="p-2">
            <button type="submit" className={`${ESTILO_BOTON} h-full w-full lg:rounded-full lg:px-7`}>
              Buscar espacios
            </button>
          </div>
        </form>
      </div>

      <div className={`${CONTENEDOR} space-y-10 pt-10`}>
        {!!listaCategorias?.length && (
          <section aria-labelledby="titulo-categorias">
            <h2 id="titulo-categorias" className="mb-4 text-2xl font-bold">Por categoría</h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {listaCategorias.map((c) => (
                <li key={c.id}>
                  <Link to={`/buscar?categoria=${c.slug}`}
                    className={`${ESTILO_TARJETA} flex h-full min-h-16 items-center px-4 py-3 font-bold hover:border-cancha hover:bg-cancha-suave`}>
                    {c.nombre}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section aria-labelledby="titulo-pasos">
          <h2 id="titulo-pasos" className="mb-4 text-2xl font-bold">Cómo se reserva</h2>
          <ol className="grid gap-6 md:grid-cols-3">
            {PASOS.map(([titulo, texto], i) => (
              <li key={titulo} className="border-t-4 border-cancha pt-3">
                <h3 className="font-bold">{i + 1}. {titulo}</h3>
                <p className="text-suave">{texto}</p>
              </li>
            ))}
          </ol>
        </section>
        {sesion.data === null && (
          <section
            aria-labelledby="titulo-duenos"
            className="flex flex-col items-start gap-5 rounded-tarjeta bg-cancha p-6 text-white sm:p-10 md:flex-row md:items-center md:justify-between"
          >
            <div>
              <h2 id="titulo-duenos" className="text-2xl font-bold sm:text-3xl">
                ¿Tienes una cancha, sala o local?
              </h2>
              <p className="mt-2 max-w-xl">
                Publícalo y recibe reservas por horas. Tú revisas cada pago antes de confirmar.
              </p>
            </div>
            <Link
              to="/registro"
              className="inline-flex min-h-11 shrink-0 items-center rounded-control bg-superficie px-6 py-3 font-bold text-cancha-oscura hover:bg-cancha-suave focus-visible:outline-white"
            >
              Publicar mi espacio
            </Link>
          </section>
        )}
        {/* El estado del servidor solo se ve si falla; el lector de pantalla siempre lo tiene */}
        <p role="status" className={salud.isError ? 'text-center text-aviso' : 'sr-only'}>
          {salud.isPending && 'Comprobando la conexión con el servidor'}
          {salud.isSuccess && 'Servidor conectado'}
          {salud.isError &&
            'No hay conexión con el servidor. Revisa que el backend esté encendido y recarga.'}
        </p>
      </div>
    </main>
  )
}
