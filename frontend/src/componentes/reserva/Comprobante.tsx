import { useMutation, useQueryClient } from '@tanstack/react-query'
import { subirComprobante, type Reserva } from '../../api/reservas'
import { CONTROL } from '../espacio/estilos'
import { Campo, Formulario } from '../Formulario'

export default function Comprobante({ reserva }: { reserva: Reserva }) {
  const consultas = useQueryClient()
  const envio = useMutation({
    mutationFn: (datos: FormData) => subirComprobante(reserva.id, datos),
    // También si falla: puede que la reserva ya haya vencido
    onSettled: () => consultas.invalidateQueries({ queryKey: ['mis-reservas'] }),
  })

  return (
    <div className="mt-3 space-y-3">
      <p className="break-words">
        {reserva.datos_pago
          ? `Paga S/ ${reserva.precio_total} a: ${reserva.datos_pago}`
          : 'El dueño aún no registró sus datos de pago. Coordina con él antes de pagar.'}
      </p>
      {/* Los nombres de los campos son los que espera la API */}
      <Formulario boton="Enviar comprobante" enviando={envio.isPending} error={envio.error}
        alEnviar={(datos) => envio.mutate(datos)}>
        <label className="block">
          <span className="mb-1 block font-bold">Forma de pago</span>
          <select name="metodo" className={CONTROL}>
            <option value="yape">Yape</option>
            <option value="transferencia">Transferencia</option>
          </select>
        </label>
        <Campo etiqueta="Número de operación" name="numero_operacion" minLength={4}
          maxLength={30} pattern="[A-Za-z0-9\-]+" />
        <Campo etiqueta="Captura del comprobante" name="archivo" type="file"
          accept="image/jpeg,image/png,image/webp" />
      </Formulario>
    </div>
  )
}
