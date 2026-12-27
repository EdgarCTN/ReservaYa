import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import * as api from '../../api/admin'
import type { CampoAtributo } from '../../api/espacios'
import { CONTROL } from '../../componentes/espacio/estilos'
import { Campo, Formulario } from '../../componentes/Formulario'

type Fila = {
  clave: string
  nombre: string
  tipo: CampoAtributo['tipo']
  obligatorio: boolean
  opciones: string
}

const aFilas = (categoria?: api.CategoriaAdmin): Fila[] =>
  Object.entries(categoria?.esquema_atributos ?? {}).map(([nombre, campo]) => ({
    clave: crypto.randomUUID(),
    nombre,
    tipo: campo.tipo,
    obligatorio: campo.obligatorio,
    opciones: campo.opciones?.join(', ') ?? '',
  }))

function aEsquema(filas: Fila[]) {
  const esquema: Record<string, CampoAtributo> = {}
  for (const f of filas) {
    const nombre = f.nombre.trim()
    if (!nombre) throw new Error('Cada atributo necesita un nombre')
    // Un objeto no admite claves repetidas: la segunda borraría a la primera sin avisar
    if (nombre in esquema) throw new Error(`El atributo "${nombre}" está repetido`)
    const opciones = f.opciones.split(',').map((o) => o.trim()).filter(Boolean)
    esquema[nombre] = {
      tipo: f.tipo,
      obligatorio: f.obligatorio,
      ...(f.tipo === 'texto' && opciones.length > 0 && { opciones }),
    }
  }
  return esquema
}

type PropsEditor = { categoria?: api.CategoriaAdmin; alTerminar: () => void }

function Editor({ categoria, alTerminar }: PropsEditor) {
  const [filas, setFilas] = useState(() => aFilas(categoria))
  const consultas = useQueryClient()
  const guardado = useMutation({
    mutationFn: async (f: FormData) =>
      api.guardarCategoria(
        {
          nombre: String(f.get('nombre')),
          slug: String(f.get('slug')),
          activa: f.has('activa'),
          esquema_atributos: aEsquema(filas),
        },
        categoria?.id,
      ),
    onSuccess: async () => {
      await consultas.invalidateQueries({ queryKey: ['admin-categorias'] })
      consultas.removeQueries({ queryKey: ['categorias'] })
      alTerminar()
    },
  })
  const cambiar = (clave: string, cambios: Partial<Fila>) =>
    setFilas(filas.map((f) => (f.clave === clave ? { ...f, ...cambios } : f)))

  return (
    <Formulario boton="Guardar categoría" enviando={guardado.isPending} error={guardado.error}
      alEnviar={(f) => guardado.mutate(f)}>
      <Campo etiqueta="Nombre" name="nombre" minLength={2} maxLength={80}
        defaultValue={categoria?.nombre} />
      <Campo etiqueta="Identificador en la dirección (ej. piscina-techada)" name="slug"
        pattern="[a-z0-9]+(\-[a-z0-9]+)*" maxLength={80} defaultValue={categoria?.slug} />
      <label className="flex gap-2">
        <input type="checkbox" name="activa" defaultChecked={categoria?.activa ?? true} />
        Activa
      </label>
      <fieldset className="space-y-3">
        <legend className="font-bold">Atributos propios</legend>
        {categoria && <p>Si cambias atributos, los espacios ya creados deberán ajustarse al editarse.</p>}
        {filas.map((fila, i) => (
          <div key={fila.clave} className="space-y-2 border-l-4 border-cancha pl-3">
            <input aria-label={`Nombre del atributo ${i + 1}`} className={CONTROL}
              value={fila.nombre} maxLength={50}
              onChange={(e) => cambiar(fila.clave, { nombre: e.target.value })} />
            <select aria-label={`Tipo del atributo ${i + 1}`} className={CONTROL} value={fila.tipo}
              onChange={(e) => cambiar(fila.clave, { tipo: e.target.value as Fila['tipo'] })}>
              <option value="texto">Texto</option>
              <option value="numero">Número</option>
              <option value="booleano">Sí o no</option>
            </select>
            {fila.tipo === 'texto' && (
              <input aria-label={`Opciones del atributo ${i + 1}`} className={CONTROL}
                placeholder="Opciones separadas por comas (opcional)" value={fila.opciones}
                onChange={(e) => cambiar(fila.clave, { opciones: e.target.value })} />
            )}
            <label className="flex gap-2">
              <input type="checkbox" checked={fila.obligatorio}
                onChange={(e) => cambiar(fila.clave, { obligatorio: e.target.checked })} />
              Obligatorio
            </label>
            <button type="button" className="underline"
              onClick={() => setFilas(filas.filter((f) => f.clave !== fila.clave))}>
              Quitar atributo
            </button>
          </div>
        ))}
        <button type="button" className="underline"
          onClick={() =>
            setFilas([...filas, { clave: crypto.randomUUID(), nombre: '', tipo: 'texto',
              obligatorio: false, opciones: '' }])
          }>
          Agregar atributo
        </button>
      </fieldset>
      <button type="button" className="underline" onClick={alTerminar}>
        Cancelar
      </button>
    </Formulario>
  )
}

export default function Categorias() {
  const lista = useQuery({ queryKey: ['admin-categorias'], queryFn: api.categorias })
  // undefined: nada abierto. null: categoría nueva
  const [editando, setEditando] = useState<api.CategoriaAdmin | null>()

  if (editando !== undefined) {
    return (
      <Editor key={editando?.id ?? 'nueva'} categoria={editando ?? undefined}
        alTerminar={() => setEditando(undefined)} />
    )
  }
  return (
    <>
      <button type="button" className="underline" onClick={() => setEditando(null)}>
        Nueva categoría
      </button>
      {lista.isError && <p role="alert" className="text-aviso">{lista.error.message}</p>}
      <ul className="mt-3 divide-y divide-tinta/20">
        {lista.data?.map((c) => (
          <li key={c.id} className="flex justify-between gap-3 py-3">
            <span>{c.nombre}{!c.activa && ' (inactiva)'}</span>
            <button type="button" className="underline" onClick={() => setEditando(c)}>
              Editar {c.nombre}
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
