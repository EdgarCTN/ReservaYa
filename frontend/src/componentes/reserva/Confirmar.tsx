import { useState } from 'react'
import { AvisoError } from '../Base'
import { ESTILO_BOTON_PELIGRO, ESTILO_BOTON_SECUNDARIO } from '../estilos'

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
      <button type="button" className={ESTILO_BOTON_PELIGRO} onClick={() => setAbierto(true)}>
        {props.accion}
      </button>
    )
  }
  return (
    <div className="space-y-2 border-l-4 border-aviso pl-3">
      <p>{props.aviso}</p>
      {props.error && <AvisoError>{props.error.message}</AvisoError>}
      <div className="flex flex-wrap gap-3">
        <button type="button" className={ESTILO_BOTON_PELIGRO}
          disabled={props.enviando} onClick={props.alConfirmar}>
          Sí, continuar
        </button>
        <button type="button" className={ESTILO_BOTON_SECUNDARIO} onClick={() => setAbierto(false)}>
          No
        </button>
      </div>
    </div>
  )
}
