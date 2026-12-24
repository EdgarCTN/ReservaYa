import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { guardarTramos, type Espacio, type Tramo } from '../../api/espacios'
import { ESTILO_BOTON } from '../Formulario'

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
const hora = (h: number) => `${String(h).padStart(2, '0')}:00`
const SELECTOR = 'rounded-md border border-tinta/40 bg-white px-2 py-1'

type Props = { espacio: Espacio; tipo: 'horarios' | 'franjas' }
type Fila = Tramo & { clave: string }

export default function Tramos({ espacio, tipo }: Props) {
  const conPrecio = tipo === 'franjas'
  const titulo = conPrecio ? 'Precios especiales' : 'Horario de atención'
  const nueva = (dia: number): Fila => ({
    clave: crypto.randomUUID(),
    dia_semana: dia,
    hora_inicio: 8,
    hora_fin: 22,
    ...(conPrecio && { precio_hora: espacio.precio_hora }),
  })
  const [filas, setFilas] = useState<Fila[]>(() =>
    espacio[tipo].map((t) => ({ ...t, clave: crypto.randomUUID() })),
  )
  const consultas = useQueryClient()
  const guardado = useMutation({
    mutationFn: () =>
      guardarTramos(espacio.id, tipo, filas.map(({ clave: _, ...tramo }) => tramo)),
    onSuccess: (actualizado) => consultas.setQueryData(['espacio', espacio.id], actualizado),
  })

  function cambiar(clave: string, cambios: Partial<Tramo>) {
    guardado.reset()
    setFilas(filas.map((f) => (f.clave === clave ? { ...f, ...cambios } : f)))
  }

  function selector(fila: Fila, campo: 'hora_inicio' | 'hora_fin', etiqueta: string) {
    const primera = campo === 'hora_inicio' ? 0 : 1
    return (
      <select aria-label={etiqueta} className={SELECTOR} value={fila[campo]}
        onChange={(e) => cambiar(fila.clave, { [campo]: Number(e.target.value) })}>
        {Array.from({ length: 24 }, (_, i) => i + primera).map((h) => (
          <option key={h} value={h}>{hora(h)}</option>
        ))}
      </select>
    )
  }

  return (
    <section className="space-y-3" aria-label={titulo}>
      <h2 className="text-xl font-bold">{titulo}</h2>
      <p>
        {conPrecio
          ? 'Reemplazan el precio base en esos días y horas, por ejemplo los fines de semana.'
          : 'Horas de Lima en las que se puede reservar. 24:00 es medianoche.'}
      </p>
      {filas.map((fila) => (
        <div key={fila.clave} className="flex flex-wrap items-center gap-2">
          <select aria-label="Día" className={SELECTOR} value={fila.dia_semana}
            onChange={(e) => cambiar(fila.clave, { dia_semana: Number(e.target.value) })}>
            {DIAS.map((dia, i) => (
              <option key={dia} value={i}>{dia}</option>
            ))}
          </select>
          {selector(fila, 'hora_inicio', 'Desde')}
          {selector(fila, 'hora_fin', 'Hasta')}
          {conPrecio && (
            <input aria-label="Precio por hora" type="number" min="0.01" step="0.01"
              className={`${SELECTOR} w-28`} value={fila.precio_hora}
              onChange={(e) => cambiar(fila.clave, { precio_hora: e.target.value })} />
          )}
          <button type="button" className="underline"
            onClick={() => setFilas(filas.filter((f) => f.clave !== fila.clave))}>
            Quitar
          </button>
        </div>
      ))}
      <div className="flex flex-wrap gap-4">
        <button type="button" className="underline" onClick={() => setFilas([...filas, nueva(0)])}>
          Agregar fila
        </button>
        {!conPrecio && filas.length === 0 && (
          <button type="button" className="underline"
            onClick={() => setFilas(DIAS.map((_, i) => nueva(i)))}>
            Llenar toda la semana
          </button>
        )}
      </div>
      {guardado.error && <p role="alert" className="text-aviso">{guardado.error.message}</p>}
      {guardado.isSuccess && <p role="status">Guardado</p>}
      <button type="button" className={ESTILO_BOTON} disabled={guardado.isPending}
        onClick={() => guardado.mutate()}>
        Guardar {conPrecio ? 'precios' : 'horario'}
      </button>
    </section>
  )
}
