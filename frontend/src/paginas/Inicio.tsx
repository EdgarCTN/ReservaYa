import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router'
import { listarCategorias } from '../api/espacios'
import { listarDistritos } from '../api/reservas'
import { consultarSalud } from '../api/salud'
import { parametrosDeBusqueda } from '../componentes/busqueda'
import CamposBusqueda from '../componentes/CamposBusqueda'
import { CONTENEDOR, ESTILO_BOTON, ESTILO_TARJETA } from '../componentes/estilos'

const PASOS = [
  ['Elige el horario', 'Busca un espacio y marca el día y las horas seguidas que quieres.'],
  ['Paga en 15 minutos', 'Paga por Yape o transferencia y sube la foto del comprobante.'],
  ['Espera la confirmación', 'El dueño revisa el comprobante y confirma tu reserva.'],
]

export default function Inicio() {
  const navegar = useNavigate()
  const salud = useQuery({ queryKey: ['salud'], queryFn: consultarSalud, retry: 1 })
  const categorias = useQuery({ queryKey: ['categorias'], queryFn: listarCategorias })
  const distritos = useQuery({ queryKey: ['distritos'], queryFn: listarDistritos })
  // Si la respuesta no es una lista, el inicio sigue funcionando sin las opciones
  const listaCategorias = Array.isArray(categorias.data) ? categorias.data : undefined
  const listaDistritos = Array.isArray(distritos.data) ? distritos.data : undefined

  return (
    <main>
      <div className="bg-cancha text-white">
        <div className={`${CONTENEDOR} py-8 sm:py-14`}>
          <h1 className="max-w-3xl text-3xl leading-tight font-bold tracking-tight sm:text-5xl">
            Alquila canchas, salas, estudios y locales por horas
          </h1>
          <p className="mt-3 text-lg">Busca por distrito, fecha y hora, y reserva en línea.</p>
          <form
            className="mt-6 grid grid-cols-2 gap-3 rounded-tarjeta bg-superficie p-4 text-tinta shadow-flotante lg:grid-cols-[1fr_1fr_1fr_1fr_auto] lg:items-end"
            onSubmit={(e) => {
              e.preventDefault()
              navegar(`/buscar?${parametrosDeBusqueda(new FormData(e.currentTarget))}`)
            }}
          >
            <CamposBusqueda categorias={listaCategorias} distritos={listaDistritos} inicial={() => ''} />
            <button type="submit" className={`${ESTILO_BOTON} col-span-2 lg:col-span-1`}>
              Buscar espacios
            </button>
          </form>
        </div>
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
        <p role="status" className="text-sm text-suave">
          {salud.isPending && 'Comprobando la conexión con el servidor'}
          {salud.isSuccess && 'Servidor conectado'}
          {salud.isError && (
            <span className="text-aviso">
              No hay conexión con el servidor. Revisa que el backend esté encendido y recarga.
            </span>
          )}
        </p>
      </div>
    </main>
  )
}
