import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import * as api from '../../api/admin'
import { NOMBRE_ESTADO, verEspacio, type Resumen } from '../../api/espacios'
import { CONTROL } from '../../componentes/espacio/estilos'
import { Campo, Formulario } from '../../componentes/Formulario'
import { ESTILO_BOTON } from '../../componentes/estilos'

function Detalle({ id }: { id: number }) {
  const espacio = useQuery({ queryKey: ['espacio', id], queryFn: () => verEspacio(id) })
  if (espacio.isError) return <p role="alert">{espacio.error.message}</p>
  const e = espacio.data
  if (!e) return <p>Cargando</p>

  return (
    <div className="space-y-2">
      {e.fotos.map((f, i) => (
        <img key={f.id} src={f.url} alt={`Foto ${i + 1} de ${e.nombre}`} className="rounded-md" />
      ))}
      {e.fotos.length === 0 && <p>No tiene fotos.</p>}
      <p>{e.direccion}. Hasta {e.capacidad} personas.</p>
      <p className="break-words">{e.descripcion}</p>
      {e.normas && <p className="break-words">Normas: {e.normas}</p>}
    </div>
  )
}

function Fila({ espacio }: { espacio: Resumen }) {
  const [abierto, setAbierto] = useState(false)
  const consultas = useQueryClient()
  const refrescar = () => {
    consultas.invalidateQueries({ queryKey: ['admin-espacios'] })
    consultas.invalidateQueries({ queryKey: ['espacio', espacio.id] })
  }
  const aprobacion = useMutation({
    mutationFn: () => api.aprobarEspacio(espacio.id),
    onSuccess: refrescar,
  })
  const rechazo = useMutation({
    mutationFn: (motivo: string) => api.rechazarEspacio(espacio.id, motivo),
    onSuccess: refrescar,
  })

  return (
    <li className="space-y-2 py-3">
      <p className="font-bold">{espacio.nombre}</p>
      <p>{espacio.distrito}. {NOMBRE_ESTADO[espacio.estado]}</p>
      <button type="button" className="underline" aria-expanded={abierto}
        onClick={() => setAbierto(!abierto)}>
        {abierto ? 'Ocultar' : 'Revisar'}
      </button>
      {abierto && (
        <>
          <Detalle id={espacio.id} />
          {espacio.estado !== 'aprobado' && (
            <button type="button" className={ESTILO_BOTON} disabled={aprobacion.isPending}
              onClick={() => aprobacion.mutate()}>
              Aprobar espacio
            </button>
          )}
          {aprobacion.error && (
            <p role="alert" className="text-aviso">{aprobacion.error.message}</p>
          )}
          {espacio.estado !== 'rechazado' && (
            <Formulario boton={espacio.estado === 'aprobado' ? 'Retirar' : 'Rechazar'}
              enviando={rechazo.isPending} error={rechazo.error}
              alEnviar={(f) => rechazo.mutate(String(f.get(`motivo-${espacio.id}`)))}>
              <Campo etiqueta="Motivo (lo verá el dueño)" name={`motivo-${espacio.id}`}
                minLength={3} maxLength={200} />
            </Formulario>
          )}
        </>
      )}
    </li>
  )
}

export default function Espacios() {
  const [estado, setEstado] = useState('pendiente')
  const lista = useQuery({
    queryKey: ['admin-espacios', estado],
    queryFn: () => api.espacios(estado),
  })

  return (
    <>
      <label className="block">
        <span className="mb-1 block font-bold">Mostrar</span>
        <select className={CONTROL} value={estado} onChange={(e) => setEstado(e.target.value)}>
          <option value="">Todos</option>
          {Object.entries(NOMBRE_ESTADO).map(([valor, nombre]) => (
            <option key={valor} value={valor}>{nombre}</option>
          ))}
        </select>
      </label>
      {lista.isError && <p role="alert" className="text-aviso">{lista.error.message}</p>}
      {lista.data?.length === 0 && <p className="mt-3">No hay espacios en este estado.</p>}
      <ul className="divide-y divide-tinta/20">
        {lista.data?.map((e) => <Fila key={e.id} espacio={e} />)}
      </ul>
    </>
  )
}
