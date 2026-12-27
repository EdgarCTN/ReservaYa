import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import * as api from '../../api/admin'
import { CONTROL } from '../../componentes/espacio/estilos'
import { Formulario } from '../../componentes/Formulario'
import { enLima } from '../../horaLima'

function Fila({ reclamo }: { reclamo: api.ReclamoAdmin }) {
  const consultas = useQueryClient()
  const envio = useMutation({
    mutationFn: (respuesta: string) => api.resolverReclamo(reclamo.id, respuesta),
    onSuccess: () => consultas.invalidateQueries({ queryKey: ['admin-reclamos'] }),
  })

  return (
    <li className="space-y-2 py-3">
      <p className="font-bold">{reclamo.asunto}</p>
      <p className="break-words">
        {reclamo.usuario} ({reclamo.correo}), {enLima(reclamo.creado_en)}
        {reclamo.reserva_id && `, reserva ${reclamo.reserva_id}`}
      </p>
      <p className="break-words">{reclamo.mensaje}</p>
      {reclamo.respuesta ? (
        <p className="break-words">Respuesta: {reclamo.respuesta}</p>
      ) : (
        <Formulario boton="Responder y cerrar" enviando={envio.isPending} error={envio.error}
          alEnviar={(f) => envio.mutate(String(f.get('respuesta')))}>
          <label className="block">
            <span className="mb-1 block font-bold">Respuesta</span>
            <textarea name="respuesta" className={CONTROL} required minLength={3}
              maxLength={2000} rows={3} />
          </label>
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
      <label className="flex gap-2">
        <input type="checkbox" checked={abiertos}
          onChange={(e) => setAbiertos(e.target.checked)} />
        Solo sin responder
      </label>
      {lista.isError && <p role="alert" className="text-aviso">{lista.error.message}</p>}
      {lista.data?.length === 0 && <p className="mt-3">No hay reclamos.</p>}
      <ul className="divide-y divide-tinta/20">
        {lista.data?.map((r) => <Fila key={r.id} reclamo={r} />)}
      </ul>
    </>
  )
}
