import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { listarCategorias } from '../api/espacios'
import { buscar, listarDistritos } from '../api/reservas'
import { AvisoError, Entrada, Esqueleto, EstadoVacio } from '../componentes/Base'
import { parametrosDeBusqueda } from '../componentes/busqueda'
import CamposBusqueda from '../componentes/CamposBusqueda'
import { ESTILO_BOTON, ESTILO_BOTON_SECUNDARIO, ESTILO_TARJETA } from '../componentes/estilos'
import { Pagina } from '../componentes/Formulario'
import TarjetaEspacio from '../componentes/TarjetaEspacio'

const REJILLA = 'grid gap-5 sm:grid-cols-2 xl:grid-cols-3'

export default function Buscar() {
  // Los filtros viven en la URL: se puede compartir la búsqueda y volver atrás
  const [parametros, setParametros] = useSearchParams()
  const [abiertos, setAbiertos] = useState(false)
  const filtros = parametros.toString()
  const categorias = useQuery({ queryKey: ['categorias'], queryFn: listarCategorias })
  const distritos = useQuery({ queryKey: ['distritos'], queryFn: listarDistritos })
  const resultados = useQuery({ queryKey: ['busqueda', filtros], queryFn: () => buscar(filtros) })
  const pagina = Number(parametros.get('pagina') ?? 1)
  const activos = [...parametros.keys()].filter((c) => c !== 'pagina' && c !== 'duracion').length

  const irA = (numero: number) => {
    const nuevos = new URLSearchParams(parametros)
    nuevos.set('pagina', String(numero))
    setParametros(nuevos)
  }
  const inicial = (nombre: string) => parametros.get(nombre) ?? ''
  const datos = resultados.data

  return (
    <Pagina titulo="Buscar espacios" ancho="amplio">
      <div className="grid items-start gap-6 lg:grid-cols-[17rem_1fr]">
        <div>
          <button type="button" className={`${ESTILO_BOTON_SECUNDARIO} w-full lg:hidden`}
            aria-expanded={abiertos} aria-controls="filtros" onClick={() => setAbiertos(!abiertos)}>
            Filtros{activos > 0 && ` (${activos})`}
          </button>
          <form
            id="filtros"
            // La clave vuelve a llenar el formulario si cambia la URL
            key={filtros}
            className={`${ESTILO_TARJETA} ${abiertos ? 'grid' : 'hidden'} mt-3 grid-cols-2 gap-3 p-4 lg:mt-0 lg:grid lg:grid-cols-1`}
            onSubmit={(e) => {
              e.preventDefault()
              setAbiertos(false)
              setParametros(parametrosDeBusqueda(new FormData(e.currentTarget)))
            }}
          >
            <CamposBusqueda categorias={categorias.data} distritos={distritos.data} inicial={inicial} />
            <Entrada etiqueta="Horas seguidas" type="number" name="duracion" min={1} max={12}
              defaultValue={inicial('duracion') || '1'} />
            <Entrada etiqueta="Personas" type="number" name="capacidad" min={1}
              defaultValue={inicial('capacidad')} />
            <Entrada etiqueta="Precio máximo por hora" type="number" name="precio_max" min={1}
              defaultValue={inicial('precio_max')} />
            <button type="submit" className={`${ESTILO_BOTON} self-end`}>Buscar</button>
          </form>
        </div>

        <div aria-busy={resultados.isPending}>
          {resultados.isPending && (
            <>
              <p className="mb-3 text-suave">Buscando</p>
              <div className={REJILLA}>
                {[1, 2, 3].map((n) => <Esqueleto key={n} className="h-72" />)}
              </div>
            </>
          )}
          {resultados.isError && <AvisoError>{resultados.error.message}</AvisoError>}
          {datos?.total === 0 && (
            <EstadoVacio titulo="No hay espacios con esos filtros. Prueba quitando alguno.">
              {activos > 0 && (
                <button type="button" className={`${ESTILO_BOTON_SECUNDARIO} mt-2`}
                  onClick={() => setParametros({})}>
                  Quitar filtros
                </button>
              )}
            </EstadoVacio>
          )}
          {datos && datos.total > 0 && (
            <p aria-live="polite" className="mb-3 text-suave">
              {datos.total} {datos.total === 1 ? 'espacio' : 'espacios'}
            </p>
          )}
          <ul className={REJILLA}>
            {datos?.resultados.map((r) => (
              <TarjetaEspacio key={r.id} espacio={r} fecha={parametros.get('fecha')} />
            ))}
          </ul>
          {datos && datos.total > datos.por_pagina && (
            <nav aria-label="Páginas" className="mt-6 flex justify-center gap-3">
              <button type="button" className={ESTILO_BOTON_SECUNDARIO} disabled={pagina <= 1}
                onClick={() => irA(pagina - 1)}>
                Anterior
              </button>
              <button type="button" className={ESTILO_BOTON_SECUNDARIO}
                disabled={pagina * datos.por_pagina >= datos.total} onClick={() => irA(pagina + 1)}>
                Siguiente
              </button>
            </nav>
          )}
        </div>
      </div>
    </Pagina>
  )
}
