import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import * as api from '../../api/admin'
import { AreaTexto, AvisoError, EstadoVacio, Etiqueta } from '../../componentes/Base'
import { ESTILO_TARJETA } from '../../componentes/estilos'
import { Formulario } from '../../componentes/Formulario'
import { enLima } from '../../horaLima'

function Fila({ reclamo }: { reclamo: api.ReclamoAdmin }) {
  const consultas = useQueryClient()
  const envio = useMutation({
    mutationFn: (respuesta: string) => api.resolverReclamo(reclamo.id, respuesta),
    onSuccess: () => consultas.invalidateQueries({ queryKey: ['admin-reclamos'] }),
  })

  return (
    <li className={`${ESTILO_TARJETA} space-y-3 p-4`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="font-bold break-words">{reclamo.asunto}</p>
        <Etiqueta tono={reclamo.respuesta ? 'bien' : 'pendiente'}>
          {reclamo.respuesta ? 'Cerrado' : 'Por responder'}
        </Etiqueta>
      </div>
      <p className="break-words text-sm text-suave">
        {reclamo.usuario} ({reclamo.correo}), {enLima(reclamo.creado_en)}
        {reclamo.reserva_id && `, reserva ${reclamo.reserva_id}`}
      </p>
      <p className="break-words">{reclamo.mensaje}</p>
      {reclamo.respuesta ? (
        <p className="break-words">Respuesta: {reclamo.respuesta}</p>
      ) : (
        <Formulario boton="Responder y cerrar" enviando={envio.isPending} error={envio.error}
          alEnviar={(f) => envio.mutate(String(f.get('respuesta')))}>
          <AreaTexto etiqueta="Respuesta" name="respuesta" required minLength={3}
            maxLength={2000} rows={3} />
        </Formulario>
      )}
    </li>
  )
}

export default function Reclamos() {
  const [abiertos, setAbiertos] = useState(true)
  const lista = useQuery({
    queryKey: ['admin-reclamos', abiertos],
    queryFn: () => api.reclamos(abiertos),
  })

  return (
    <>
      <label className="mb-3 flex min-h-11 items-center gap-3">
        <input type="checkbox" className="size-5 accent-cancha" checked={abiertos}
          onChange={(e) => setAbiertos(e.target.checked)} />
        Solo sin responder
      </label>
      {lista.isError && <AvisoError>{lista.error.message}</AvisoError>}
      {lista.data?.length === 0 && <EstadoVacio titulo="No hay reclamos." />}
      <ul className="space-y-3">
        {lista.data?.map((r) => <Fila key={r.id} reclamo={r} />)}
      </ul>
    </>
  )
}
