import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { misReservas, type EstadoReserva, type Reserva } from '../api/reservas'
import { Pagina } from '../componentes/Formulario'
import { enLima } from '../horaLima'

const NOMBRES: Record<EstadoReserva, string> = {
  pendiente_pago: 'Pendiente de pago',
  en_revision: 'Comprobante en revisión',
  confirmada: 'Confirmada',
  rechazada: 'Rechazada',
  cancelada: 'Cancelada',
  vencida: 'Vencida',
}

function Fila({ reserva, ahora }: { reserva: Reserva; ahora: number }) {
  const segundos = reserva.vence_en
    ? Math.max(0, Math.floor((Date.parse(reserva.vence_en) - ahora) / 1000))
    : 0
  const porPagar = reserva.estado === 'pendiente_pago'
  // El servidor tarda hasta un minuto en marcarla, pero el plazo ya terminó
  const estado = porPagar && segundos === 0 ? 'vencida' : reserva.estado

  return (
    <li className="py-4">
      <Link to={`/espacios/${reserva.espacio_id}`} className="font-bold underline">
        {reserva.espacio}
      </Link>
      <p>{enLima(reserva.inicio)} a {enLima(reserva.fin)}</p>
      <p>S/ {reserva.precio_total}. {NOMBRES[estado]}</p>
      {estado === 'pendiente_pago' && (
        <p className="text-aviso">
          Te quedan {Math.floor(segundos / 60)}:{String(segundos % 60).padStart(2, '0')} para
          enviar el comprobante. La subida todavía no está disponible.
        </p>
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
