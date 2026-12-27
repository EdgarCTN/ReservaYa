const PASOS = ['Reservar', 'Pagar', 'En revisión', 'Confirmación']

/** Dónde va la reserva. `actual` empieza en 0. */
export default function Pasos({ actual }: { actual: number }) {
  return (
    <ol aria-label="Pasos de la reserva" className="grid grid-cols-4 gap-1 text-xs">
      {PASOS.map((paso, i) => (
        <li
          key={paso}
          aria-current={i === actual ? 'step' : undefined}
          className={`border-t-4 pt-1 ${i <= actual ? 'border-cancha' : 'border-borde'} ${i === actual ? 'font-bold' : 'text-suave'}`}
        >
          {paso}
        </li>
      ))}
    </ol>
  )
}
