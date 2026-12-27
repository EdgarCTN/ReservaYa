import { useMutation, useQueryClient } from '@tanstack/react-query'
import { calificar } from '../../api/panel'
import { CONTROL } from '../espacio/estilos'
import { Formulario } from '../Formulario'

export default function Calificar({ reserva }: { reserva: number }) {
  const consultas = useQueryClient()
  const envio = useMutation({
    mutationFn: (datos: { puntuacion: number; comentario: string }) => calificar(reserva, datos),
    onSuccess: () => consultas.invalidateQueries({ queryKey: ['mis-reservas'] }),
  })

  return (
    <Formulario boton="Calificar" enviando={envio.isPending} error={envio.error}
      alEnviar={(f) =>
        envio.mutate({
          puntuacion: Number(f.get('puntuacion')),
          comentario: String(f.get('comentario')),
        })
      }>
      <label className="block">
        <span className="mb-1 block font-bold">Puntuación (5 es excelente)</span>
        <select name="puntuacion" className={CONTROL} defaultValue="5">
          {[5, 4, 3, 2, 1].map((n) => <option key={n}>{n}</option>)}
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block font-bold">Comentario (opcional)</span>
        <textarea name="comentario" className={CONTROL} maxLength={500} rows={2} />
      </label>
    </Formulario>
  )
}
