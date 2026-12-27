import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import {
  cancelarReserva,
  misReservas,
  NOMBRE_RESERVA,
  rutaComprobante,
  type EstadoReserva,
  type Reserva,
} from '../api/reservas'
import { AvisoError, Cargando, EstadoVacio, Etiqueta } from '../componentes/Base'
import { ESTILO_BOTON, ESTILO_TARJETA } from '../componentes/estilos'
import { Pagina } from '../componentes/Formulario'
import Pasos from '../componentes/Pasos'
import Calificar from '../componentes/reserva/Calificar'
import Comprobante from '../componentes/reserva/Comprobante'
import Confirmar from '../componentes/reserva/Confirmar'
import Reprogramar from '../componentes/reserva/Reprogramar'
import { enLima } from '../horaLima'

const TONOS = {
  pendiente_pago: 'pendiente',
  en_revision: 'pendiente',
  confirmada: 'bien',
  rechazada: 'mal',
  cancelada: 'neutro',
  vencida: 'neutro',
} as const satisfies Record<EstadoReserva, string>
// Las rechazadas, canceladas y vencidas ya salieron del recorrido
const PASO: Partial<Record<EstadoReserva, number>> = { pendiente_pago: 1, en_revision: 2, confirmada: 3 }
const ENLACE = 'inline-flex min-h-11 items-center text-cancha underline underline-offset-4'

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
    <li className={`${ESTILO_TARJETA} space-y-3 p-4 sm:p-5`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <Link to={`/espacios/${reserva.espacio_id}`} className="text-lg font-bold break-words underline underline-offset-4">
          {reserva.espacio}
        </Link>
        <Etiqueta tono={TONOS[estado]}>{NOMBRE_RESERVA[estado]}</Etiqueta>
      </div>
      <div>
        <p>{enLima(reserva.inicio)} a {enLima(reserva.fin)}</p>
        <p className="font-bold">S/ {reserva.precio_total}</p>
      </div>
      {PASO[estado] !== undefined && <Pasos actual={PASO[estado]} />}
      {estado === 'en_revision' && <p>El dueño revisará tu comprobante. No tienes que hacer nada más.</p>}
      {estado === 'confirmada' && <p>Tu horario está reservado.</p>}
      {estado === 'rechazada' && <p>Motivo: {reserva.motivo_rechazo}</p>}
      {Number(reserva.monto_reembolso) > 0 && (
        <p>El dueño debe devolverte S/ {reserva.monto_reembolso} por Yape o transferencia.</p>
      )}
      {estado === 'pendiente_pago' && (
        <div className="border-t border-borde pt-3">
          <p className="rounded-control bg-ambar-suave px-4 py-3 font-bold text-ambar">
            Te quedan {Math.floor(segundos / 60)}:{String(segundos % 60).padStart(2, '0')} para
            enviar el comprobante.
          </p>
          <Comprobante reserva={reserva} />
        </div>
      )}
      {reserva.puntuacion != null && <p>Tu calificación: {reserva.puntuacion} de 5</p>}
      {reserva.puede_calificar && <Calificar reserva={reserva.id} />}
      <div className="flex flex-wrap items-center gap-x-5">
        {reserva.tiene_comprobante && (
          <a href={rutaComprobante(reserva.id)} target="_blank" rel="noreferrer" className={ENLACE}>
            Ver mi comprobante
          </a>
        )}
        <Link to={`/reclamos?reserva=${reserva.id}`} className={ENLACE}>
          Tengo un problema
        </Link>
      </div>
      {reserva.puede_reprogramar && <Reprogramar reserva={reserva} />}
      {estado !== 'vencida' && devolucion != null && (
        <div className="border-t border-borde pt-3">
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
    <Pagina titulo="Mis reservas" ancho="medio">
      {reservas.isPending && <Cargando />}
      {reservas.isError && <AvisoError>{reservas.error.message}</AvisoError>}
      {reservas.data?.length === 0 && (
        <EstadoVacio titulo="Todavía no tienes reservas.">
          <Link to="/buscar" className={`${ESTILO_BOTON} mt-2`}>Buscar espacios</Link>
        </EstadoVacio>
      )}
      <ul className="space-y-4">
        {reservas.data?.map((r) => <Fila key={r.id} reserva={r} ahora={ahora} />)}
      </ul>
    </Pagina>
  )
}
