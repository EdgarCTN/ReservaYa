import { useState } from 'react'

type Props = {
  accion: string
  aviso: string
  enviando: boolean
  error: Error | null
  alConfirmar: () => void
}

/** Pide una segunda pulsación antes de algo que no se puede deshacer. */
export default function Confirmar(props: Props) {
  const [abierto, setAbierto] = useState(false)

  if (!abierto) {
    return (
      <button type="button" className="underline" onClick={() => setAbierto(true)}>
        {props.accion}
      </button>
    )
  }
  return (
    <div className="space-y-2 border-l-4 border-aviso pl-3">
      <p>{props.aviso}</p>
      {props.error && <p role="alert" className="text-aviso">{props.error.message}</p>}
      <div className="flex gap-4">
        <button type="button" className="font-bold text-aviso underline"
          disabled={props.enviando} onClick={props.alConfirmar}>
          Sí, continuar
        </button>
        <button type="button" className="underline" onClick={() => setAbierto(false)}>
          No
        </button>
      </div>
    </div>
  )
}
