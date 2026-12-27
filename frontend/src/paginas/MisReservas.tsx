import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import {
  cancelarReserva,
  misReservas,
  NOMBRE_RESERVA,
  rutaComprobante,
  type Reserva,
} from '../api/reservas'
import { Pagina } from '../componentes/Formulario'
import Calificar from '../componentes/reserva/Calificar'
import Comprobante from '../componentes/reserva/Comprobante'
import Confirmar from '../componentes/reserva/Confirmar'
import Reprogramar from '../componentes/reserva/Reprogramar'
import { enLima } from '../horaLima'

function Fila({ reserva, ahora }: { reserva: Reserva; ahora: number }) {
  const consultas = useQueryClient()
  const baja = useMutation({
    mutationFn: () => cancelarReserva(reserva.id),
    onSuccess: () => consultas.invalidateQueries({ queryKey: ['mis-reservas'] }),
  })
  const segundos = reserva.vence_en
    ? Math.max(0, Math.floor((Date.parse(reserva.vence_en) - ahora) / 1000))
    : 0
  // El servidor tarda hasta un minuto en marcarla, pero el plazo ya terminó
  const estado =
    reserva.estado === 'pendiente_pago' && segundos === 0 ? 'vencida' : reserva.estado
  const devolucion = reserva.reembolso_si_cancela

  return (
    <li className="space-y-2 py-4">
      <Link to={`/espacios/${reserva.espacio_id}`} className="font-bold underline">
        {reserva.espacio}
      </Link>
      <p>{enLima(reserva.inicio)} a {enLima(reserva.fin)}</p>
      <p>S/ {reserva.precio_total}. {NOMBRE_RESERVA[estado]}</p>
      {estado === 'rechazada' && <p>Motivo: {reserva.motivo_rechazo}</p>}
      {Number(reserva.monto_reembolso) > 0 && (
        <p>El dueño debe devolverte S/ {reserva.monto_reembolso} por Yape o transferencia.</p>
      )}
      {reserva.tiene_comprobante && (
        <a href={rutaComprobante(reserva.id)} target="_blank" rel="noreferrer"
          className="block underline">
          Ver mi comprobante
        </a>
      )}
      {estado === 'pendiente_pago' && (
        <>
          <p className="text-aviso">
            Te quedan {Math.floor(segundos / 60)}:{String(segundos % 60).padStart(2, '0')} para
            enviar el comprobante.
          </p>
          <Comprobante reserva={reserva} />
        </>
      )}
      {reserva.puntuacion != null && <p>Tu calificación: {reserva.puntuacion} de 5</p>}
      {reserva.puede_calificar && <Calificar reserva={reserva.id} />}
      <Link to={`/reclamos?reserva=${reserva.id}`} className="block underline">
        Tengo un problema
      </Link>
      {reserva.puede_reprogramar && <Reprogramar reserva={reserva} />}
      {estado !== 'vencida' && devolucion != null && (
        <div>
          <Confirmar
            accion="Cancelar reserva"
            aviso={
              Number(devolucion) > 0
                ? `Se te devolverán S/ ${devolucion}.`
                : estado === 'pendiente_pago'
                  ? 'Se liberará el horario.'
                  : 'No habrá devolución.'
            }
            enviando={baja.isPending}
            error={baja.error}
            alConfirmar={() => baja.mutate()}
          />
        </div>
      )}
    </li>
  )
}

export default function MisReservas() {
  const reservas = useQuery({ queryKey: ['mis-reservas'], queryFn: misReservas })
  const [ahora, setAhora] = useState(Date.now)

  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), 1000)
    return () => clearInterval(reloj)
  }, [])

  return (
    <Pagina titulo="Mis reservas">
      {reservas.isPending && <p>Cargando</p>}
      {reservas.isError && <p role="alert" className="text-aviso">{reservas.error.message}</p>}
      {reservas.data?.length === 0 && (
        <p>
          Todavía no tienes reservas. <Link to="/buscar" className="underline">Buscar espacios</Link>
        </p>
      )}
      <ul className="divide-y divide-tinta/20">
        {reservas.data?.map((r) => <Fila key={r.id} reserva={r} ahora={ahora} />)}
      </ul>
    </Pagina>
  )
}
