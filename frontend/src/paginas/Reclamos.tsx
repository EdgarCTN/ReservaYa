import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { crearReclamo, misReclamos } from '../api/panel'
import { AreaTexto, AvisoError, EstadoVacio, Exito, Tarjeta } from '../componentes/Base'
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
    <Pagina titulo="Reclamos" ancho="medio">
      {reserva && <p className="mb-4">Sobre la reserva número {reserva}.</p>}
      {alta.isSuccess ? (
        <Exito>Recibimos tu reclamo. La respuesta aparecerá aquí.</Exito>
      ) : (
        <Tarjeta>
        <Formulario boton="Enviar reclamo" enviando={alta.isPending} error={alta.error}
          alEnviar={(f) =>
            alta.mutate({
              asunto: String(f.get('asunto')),
              mensaje: String(f.get('mensaje')),
              reserva_id: reserva,
            })
          }>
          <Campo etiqueta="Asunto" name="asunto" minLength={3} maxLength={120} />
          <AreaTexto etiqueta="¿Qué pasó?" name="mensaje" required minLength={10}
            maxLength={2000} rows={4} />
        </Formulario>
        </Tarjeta>
      )}
      {reclamos.isError && (
        <div className="mt-4"><AvisoError>{reclamos.error.message}</AvisoError></div>
      )}
      {reclamos.data?.length === 0 && (
        <div className="mt-8"><EstadoVacio titulo="Todavía no tienes reclamos." /></div>
      )}
      <ul className="mt-8 divide-y divide-borde">
        {reclamos.data?.map((r) => (
          <li key={r.id} className="space-y-1 py-4">
            <p className="font-bold">{r.asunto}</p>
            <p className="text-sm text-suave">{enLima(r.creado_en)}</p>
            <p className="break-words">{r.mensaje}</p>
            <p className="border-l-4 border-borde pl-3 break-words">
              {r.respuesta ? `Respuesta: ${r.respuesta}` : 'Sin respuesta todavía'}
            </p>
          </li>
        ))}
      </ul>
    </Pagina>
  )
}
