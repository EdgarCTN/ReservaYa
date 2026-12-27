import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import * as api from '../../api/admin'
import { NOMBRE_ESTADO, verEspacio, type Resumen } from '../../api/espacios'
import { AvisoError, Cargando, EstadoVacio, Etiqueta, Selector } from '../../componentes/Base'
import { Campo, Formulario } from '../../componentes/Formulario'
import { ESTILO_BOTON, ESTILO_BOTON_PELIGRO, ESTILO_BOTON_SECUNDARIO, ESTILO_TARJETA } from '../../componentes/estilos'

const TONOS = { rechazado: 'mal', pendiente: 'pendiente', aprobado: 'bien' } as const

function Detalle({ id }: { id: number }) {
  const espacio = useQuery({ queryKey: ['espacio', id], queryFn: () => verEspacio(id) })
  if (espacio.isError) return <AvisoError>{espacio.error.message}</AvisoError>
  const e = espacio.data
  if (!e) return <Cargando />

  return (
    <div className="space-y-2">
      {e.fotos.map((f, i) => (
        <img key={f.id} src={f.url} alt={`Foto ${i + 1} de ${e.nombre}`} className="max-h-64 w-full rounded-control object-cover" />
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
    <li className={`${ESTILO_TARJETA} space-y-3 p-4`}>
      <p className="font-bold">{espacio.nombre}</p>
      <p className="flex flex-wrap items-center gap-2 text-suave">
        {espacio.distrito}
        <Etiqueta tono={TONOS[espacio.estado]}>{NOMBRE_ESTADO[espacio.estado]}</Etiqueta>
      </p>
      <button type="button" className={ESTILO_BOTON_SECUNDARIO} aria-expanded={abierto}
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
            <AvisoError>{aprobacion.error.message}</AvisoError>
          )}
          {espacio.estado !== 'rechazado' && (
            <div className="border-t border-borde pt-3">
            <Formulario estiloBoton={ESTILO_BOTON_PELIGRO} boton={espacio.estado === 'aprobado' ? 'Retirar' : 'Rechazar'}
              enviando={rechazo.isPending} error={rechazo.error}
              alEnviar={(f) => rechazo.mutate(String(f.get(`motivo-${espacio.id}`)))}>
              <Campo etiqueta="Motivo (lo verá el dueño)" name={`motivo-${espacio.id}`}
                minLength={3} maxLength={200} />
            </Formulario>
            </div>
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
      <Selector etiqueta="Mostrar" name="estado" value={estado}
        onChange={(e) => setEstado(e.target.value)}>
        <option value="">Todos</option>
        {Object.entries(NOMBRE_ESTADO).map(([valor, nombre]) => (
          <option key={valor} value={valor}>{nombre}</option>
        ))}
      </Selector>
      {lista.isError && <AvisoError>{lista.error.message}</AvisoError>}
      {lista.data?.length === 0 && <div className="mt-3"><EstadoVacio titulo="No hay espacios en este estado." /></div>}
      <ul className="mt-4 space-y-3">
        {lista.data?.map((e) => <Fila key={e.id} espacio={e} />)}
      </ul>
    </>
  )
}
