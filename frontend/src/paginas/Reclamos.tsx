import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { crearReclamo, misReclamos } from '../api/panel'
import { CONTROL } from '../componentes/espacio/estilos'
import { Campo, Formulario, Pagina } from '../componentes/Formulario'
import { enLima } from '../horaLima'

export default function Reclamos() {
  const reserva = Number(useSearchParams()[0].get('reserva')) || null
  const consultas = useQueryClient()
  const reclamos = useQuery({ queryKey: ['reclamos'], queryFn: misReclamos })
  const alta = useMutation({
    mutationFn: crearReclamo,
    onSuccess: () => consultas.invalidateQueries({ queryKey: ['reclamos'] }),
  })

  return (
    <Pagina titulo="Reclamos">
      {reserva && <p className="mb-4">Sobre la reserva número {reserva}.</p>}
      {alta.isSuccess ? (
        <p role="status">Recibimos tu reclamo. La respuesta aparecerá aquí.</p>
      ) : (
        <Formulario boton="Enviar reclamo" enviando={alta.isPending} error={alta.error}
          alEnviar={(f) =>
            alta.mutate({
              asunto: String(f.get('asunto')),
              mensaje: String(f.get('mensaje')),
              reserva_id: reserva,
            })
          }>
          <Campo etiqueta="Asunto" name="asunto" minLength={3} maxLength={120} />
          <label className="block">
            <span className="mb-1 block font-bold">¿Qué pasó?</span>
            <textarea name="mensaje" className={CONTROL} required minLength={10}
              maxLength={2000} rows={4} />
          </label>
        </Formulario>
      )}
      {reclamos.isError && (
        <p role="alert" className="mt-4 text-aviso">{reclamos.error.message}</p>
      )}
      <ul className="mt-8 divide-y divide-tinta/20">
        {reclamos.data?.map((r) => (
          <li key={r.id} className="py-3">
            <p className="font-bold">{r.asunto}</p>
            <p className="text-sm">{enLima(r.creado_en)}</p>
            <p className="break-words">{r.mensaje}</p>
            <p className="mt-1 break-words">
              {r.respuesta ? `Respuesta: ${r.respuesta}` : 'Sin respuesta todavía'}
            </p>
          </li>
        ))}
      </ul>
    </Pagina>
  )
}
