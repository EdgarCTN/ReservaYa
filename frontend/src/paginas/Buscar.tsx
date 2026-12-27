import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { listarCategorias } from '../api/espacios'
import { buscar, listarDistritos } from '../api/reservas'
import { CONTROL } from '../componentes/espacio/estilos'
import { Pagina } from '../componentes/Formulario'
import { ESTILO_BOTON } from '../componentes/estilos'
import { hoyEnLima, textoHora } from '../horaLima'

function Filtro({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block font-bold">{titulo}</span>
      {children}
    </label>
  )
}

export default function Buscar() {
  // Los filtros viven en la URL: se puede compartir la búsqueda y volver atrás
  const [parametros, setParametros] = useSearchParams()
  const filtros = parametros.toString()
  const categorias = useQuery({ queryKey: ['categorias'], queryFn: listarCategorias })
  const distritos = useQuery({ queryKey: ['distritos'], queryFn: listarDistritos })
  const resultados = useQuery({ queryKey: ['busqueda', filtros], queryFn: () => buscar(filtros) })
  const pagina = Number(parametros.get('pagina') ?? 1)
  const fecha = parametros.get('fecha')

  function enviar(datos: FormData) {
    const nuevos = new URLSearchParams()
    for (const [clave, valor] of datos) if (valor) nuevos.set(clave, String(valor))
    // La API necesita fecha para buscar por hora
    if (nuevos.has('hora') && !nuevos.has('fecha')) nuevos.set('fecha', hoyEnLima())
    if (!nuevos.has('hora')) nuevos.delete('duracion')
    setParametros(nuevos)
  }

  const irA = (numero: number) => {
    const nuevos = new URLSearchParams(parametros)
    nuevos.set('pagina', String(numero))
    setParametros(nuevos)
  }
  const inicial = (nombre: string) => parametros.get(nombre) ?? ''
  const datos = resultados.data

  return (
    <Pagina titulo="Buscar espacios">
      <form
        // La clave vuelve a llenar el formulario si cambia la URL o llegan las opciones
        key={`${filtros}-${categorias.data?.length}-${distritos.data?.length}`}
        className="grid grid-cols-2 gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          enviar(new FormData(e.currentTarget))
        }}
      >
        <Filtro titulo="Categoría">
          <select name="categoria" className={CONTROL} defaultValue={inicial('categoria')}>
            <option value="">Todas</option>
            {categorias.data?.map((c) => (
              <option key={c.id} value={c.slug}>{c.nombre}</option>
            ))}
          </select>
        </Filtro>
        <Filtro titulo="Distrito">
          <select name="distrito" className={CONTROL} defaultValue={inicial('distrito')}>
            <option value="">Todos</option>
            {distritos.data?.map((d) => <option key={d}>{d}</option>)}
          </select>
        </Filtro>
        <Filtro titulo="Fecha">
          <input type="date" name="fecha" min={hoyEnLima()} className={CONTROL}
            defaultValue={inicial('fecha')} />
        </Filtro>
        <Filtro titulo="Hora">
          <select name="hora" className={CONTROL} defaultValue={inicial('hora')}>
            <option value="">Cualquiera</option>
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>{textoHora(h)}</option>
            ))}
          </select>
        </Filtro>
        <Filtro titulo="Horas seguidas">
          <input type="number" name="duracion" min={1} max={12} className={CONTROL}
            defaultValue={inicial('duracion') || '1'} />
        </Filtro>
        <Filtro titulo="Personas">
          <input type="number" name="capacidad" min={1} className={CONTROL}
            defaultValue={inicial('capacidad')} />
        </Filtro>
        <Filtro titulo="Precio máximo por hora">
          <input type="number" name="precio_max" min={1} className={CONTROL}
            defaultValue={inicial('precio_max')} />
        </Filtro>
        <button type="submit" className={`${ESTILO_BOTON} self-end`}>Buscar</button>
      </form>

      {resultados.isPending && <p className="mt-6">Buscando</p>}
      {resultados.isError && (
        <p role="alert" className="mt-6 text-aviso">{resultados.error.message}</p>
      )}
      {datos?.total === 0 && (
        <p className="mt-6">No hay espacios con esos filtros. Prueba quitando alguno.</p>
      )}
      <ul className="mt-6 space-y-6">
        {datos?.resultados.map((r) => (
          <li key={r.id}>
            {r.foto && (
              <img src={r.foto} alt="" className="mb-2 aspect-video w-full rounded-md object-cover" />
            )}
            <Link to={`/espacios/${r.id}${fecha ? `?fecha=${fecha}` : ''}`}
              className="text-lg font-bold underline">
              {r.nombre}
            </Link>
            <p>{r.distrito}, hasta {r.capacidad} personas</p>
            <p>
              {r.precio_total
                ? `S/ ${r.precio_total} por el horario elegido`
                : `S/ ${r.precio_hora} por hora`}
            </p>
          </li>
        ))}
      </ul>
      {datos && datos.total > datos.por_pagina && (
        <nav aria-label="Páginas" className="mt-6 flex gap-4">
          <button type="button" className="underline disabled:opacity-40" disabled={pagina <= 1}
            onClick={() => irA(pagina - 1)}>
            Anterior
          </button>
          <button type="button" className="underline disabled:opacity-40"
            disabled={pagina * datos.por_pagina >= datos.total} onClick={() => irA(pagina + 1)}>
            Siguiente
          </button>
        </nav>
      )}
    </Pagina>
  )
}
