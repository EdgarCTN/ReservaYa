import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { reprogramar, type NuevoHorario, type Reserva } from '../../api/reservas'
import { hoyEnLima, sumarDias, textoHora } from '../../horaLima'
import { Selector } from '../Base'
import { ESTILO_BOTON_SECUNDARIO } from '../estilos'
import { Campo, Formulario } from '../Formulario'

export default function Reprogramar({ reserva }: { reserva: Reserva }) {
  const [abierto, setAbierto] = useState(false)
  const consultas = useQueryClient()
  const cambio = useMutation({
    mutationFn: (horario: NuevoHorario) => reprogramar(reserva.id, horario),
    onSuccess: () => consultas.invalidateQueries({ queryKey: ['mis-reservas'] }),
  })
  const horas = (Date.parse(reserva.fin) - Date.parse(reserva.inicio)) / 3_600_000

  if (!abierto) {
    return (
      <button type="button" className={ESTILO_BOTON_SECUNDARIO} onClick={() => setAbierto(true)}>
        Reprogramar
      </button>
    )
  }
  return (
    <div className="space-y-3">
      <p>
        Puedes hacerlo una sola vez. Dura {horas} h y el nuevo horario no puede costar más.
      </p>
      <Formulario boton="Cambiar horario" enviando={cambio.isPending} error={cambio.error}
        alEnviar={(datos) => {
          const desde = Number(datos.get('desde'))
          cambio.mutate({
            fecha: String(datos.get('fecha')),
            hora_inicio: desde,
            hora_fin: desde + horas,
          })
        }}>
        <Campo etiqueta="Nueva fecha" name="fecha" type="date" min={hoyEnLima()}
          max={sumarDias(hoyEnLima(), 90)} />
        <Selector etiqueta="Nueva hora de inicio" name="desde">
          {Array.from({ length: 25 - horas }, (_, h) => (
            <option key={h} value={h}>{textoHora(h)}</option>
          ))}
        </Selector>
      </Formulario>
    </div>
  )
}
