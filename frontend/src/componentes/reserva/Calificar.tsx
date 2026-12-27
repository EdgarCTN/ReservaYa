import { useMutation, useQueryClient } from '@tanstack/react-query'
import { calificar } from '../../api/panel'
import { AreaTexto, Selector } from '../Base'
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
      <Selector etiqueta="Puntuación (5 es excelente)" name="puntuacion" defaultValue="5">
        {[5, 4, 3, 2, 1].map((n) => <option key={n}>{n}</option>)}
      </Selector>
      <AreaTexto etiqueta="Comentario (opcional)" name="comentario" maxLength={500} rows={2} />
    </Formulario>
  )
}
