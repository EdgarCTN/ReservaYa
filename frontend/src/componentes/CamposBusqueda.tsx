import type { Categoria } from '../api/espacios'
import { hoyEnLima, textoHora } from '../horaLima'
import { Entrada, Selector } from './Base'

type Props = {
  categorias?: Categoria[]
  distritos?: string[]
  inicial: (nombre: string) => string
}

// Los cuatro filtros que comparten el inicio y la búsqueda. Cada selector se vuelve a
// crear cuando llegan sus opciones, sin borrar lo ya escrito en los demás campos
export default function CamposBusqueda({ categorias, distritos, inicial }: Props) {
  return (
    <>
      <Selector key={`c${categorias?.length}`} etiqueta="Categoría" name="categoria"
        defaultValue={inicial('categoria')}>
        <option value="">Todas</option>
        {categorias?.map((c) => (
          <option key={c.id} value={c.slug}>{c.nombre}</option>
        ))}
      </Selector>
      <Selector key={`d${distritos?.length}`} etiqueta="Distrito" name="distrito"
        defaultValue={inicial('distrito')}>
        <option value="">Todos</option>
        {distritos?.map((d) => <option key={d}>{d}</option>)}
      </Selector>
      <Entrada etiqueta="Fecha" type="date" name="fecha" min={hoyEnLima()}
        defaultValue={inicial('fecha')} />
      <Selector etiqueta="Hora" name="hora" defaultValue={inicial('hora')}>
        <option value="">Cualquiera</option>
        {Array.from({ length: 24 }, (_, h) => (
          <option key={h} value={h}>{textoHora(h)}</option>
        ))}
      </Selector>
    </>
  )
}
