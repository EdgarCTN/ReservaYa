import { useState } from 'react'
import type { CampoAtributo, Categoria, Espacio, EspacioDatos } from '../../api/espacios'
import { Campo, Formulario } from '../Formulario'
import { CONTROL } from './estilos'

type Props = {
  categorias: Categoria[]
  espacio?: Espacio
  enviando: boolean
  error: Error | null
  alGuardar: (datos: EspacioDatos) => void
}

type PropsAtributo = { nombre: string; campo: CampoAtributo; valor?: string | number | boolean }

function Atributo({ nombre, campo, valor }: PropsAtributo) {
  const id = `atributo-${nombre}`
  const titulo = nombre.replaceAll('_', ' ')
  if (campo.tipo === 'booleano') {
    return (
      <label className="flex gap-2">
        <input type="checkbox" name={id} defaultChecked={valor === true} />
        {titulo}
      </label>
    )
  }
  const comunes = {
    id,
    name: id,
    className: CONTROL,
    required: campo.obligatorio,
    defaultValue: valor === undefined ? '' : String(valor),
  }
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-bold first-letter:uppercase">
        {titulo}
      </label>
      {campo.opciones ? (
        <select {...comunes}>
          <option value="">Elige una opción</option>
          {campo.opciones.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      ) : (
        <input {...comunes} type={campo.tipo === 'numero' ? 'number' : 'text'} step="any" />
      )}
    </div>
  )
}

export default function FormularioEspacio(props: Props) {
  const { categorias, espacio } = props
  const [categoriaId, setCategoriaId] = useState(espacio?.categoria_id ?? categorias[0]?.id)
  const categoria = categorias.find((c) => c.id === categoriaId)

  function enviar(datos: FormData) {
    const leer = (nombre: string) => String(datos.get(nombre) ?? '').trim()
    const atributos: EspacioDatos['atributos'] = {}
    for (const [nombre, campo] of Object.entries(categoria?.esquema_atributos ?? {})) {
      const clave = `atributo-${nombre}`
      if (campo.tipo === 'booleano') atributos[nombre] = datos.has(clave)
      else if (leer(clave)) {
        atributos[nombre] = campo.tipo === 'numero' ? Number(leer(clave)) : leer(clave)
      }
    }
    props.alGuardar({
      categoria_id: Number(categoriaId),
      nombre: leer('nombre'),
      descripcion: leer('descripcion'),
      distrito: leer('distrito'),
      direccion: leer('direccion'),
      capacidad: Number(leer('capacidad')),
      precio_hora: leer('precio_hora'),
      atributos,
      servicios: leer('servicios')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      normas: leer('normas'),
    })
  }

  return (
    <Formulario
      boton={espacio ? 'Guardar datos' : 'Publicar espacio'}
      enviando={props.enviando}
      error={props.error}
      alEnviar={enviar}
    >
      <div>
        <label htmlFor="categoria" className="mb-1 block font-bold">
          Categoría
        </label>
        <select
          id="categoria"
          className={CONTROL}
          value={categoriaId}
          onChange={(e) => setCategoriaId(Number(e.target.value))}
        >
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
      </div>
      <Campo etiqueta="Nombre del espacio" name="nombre" minLength={3} maxLength={120}
        defaultValue={espacio?.nombre} />
      <div>
        <label htmlFor="descripcion" className="mb-1 block font-bold">
          Descripción
        </label>
        <textarea id="descripcion" name="descripcion" className={CONTROL} required
          minLength={10} maxLength={2000} rows={3} defaultValue={espacio?.descripcion} />
      </div>
      <Campo etiqueta="Distrito" name="distrito" minLength={2} maxLength={80}
        defaultValue={espacio?.distrito} />
      <Campo etiqueta="Dirección" name="direccion" minLength={5} maxLength={200}
        defaultValue={espacio?.direccion} />
      <Campo etiqueta="Capacidad (personas)" name="capacidad" type="number" min={1} max={10000}
        defaultValue={espacio?.capacidad} />
      <Campo etiqueta="Precio por hora (S/)" name="precio_hora" type="number" min={0.01}
        step={0.01} defaultValue={espacio?.precio_hora} />
      {Object.entries(categoria?.esquema_atributos ?? {}).map(([nombre, campo]) => (
        <Atributo key={`${categoriaId}-${nombre}`} nombre={nombre} campo={campo}
          valor={espacio?.atributos[nombre]} />
      ))}
      <div>
        <label htmlFor="servicios" className="mb-1 block font-bold">
          Servicios, separados por comas
        </label>
        <input id="servicios" name="servicios" className={CONTROL}
          defaultValue={espacio?.servicios.join(', ')} />
      </div>
      <div>
        <label htmlFor="normas" className="mb-1 block font-bold">
          Normas de uso
        </label>
        <textarea id="normas" name="normas" className={CONTROL} maxLength={2000} rows={3}
          defaultValue={espacio?.normas} />
      </div>
    </Formulario>
  )
}
