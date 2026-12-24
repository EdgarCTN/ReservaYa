import { useState, type InputHTMLAttributes, type ReactNode } from 'react'

export const ESTILO_BOTON =
  'rounded-md bg-cancha px-5 py-3 font-bold text-white disabled:opacity-60'

export function Pagina({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-md px-6 py-12">
      <h1 className="mb-6 text-3xl font-bold">{titulo}</h1>
      {children}
    </main>
  )
}

type PropsCampo = InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; name: string }

export function Campo({ etiqueta, type = 'text', ...resto }: PropsCampo) {
  const [visible, setVisible] = useState(false)
  const esClave = type === 'password'

  return (
    <div>
      <label className="mb-1 block font-bold" htmlFor={resto.name}>
        {etiqueta}
      </label>
      <input
        {...resto}
        id={resto.name}
        type={esClave && visible ? 'text' : type}
        required
        className="w-full rounded-md border border-tinta/40 bg-white px-3 py-2"
      />
      {esClave && (
        <button type="button" className="mt-1 underline" onClick={() => setVisible(!visible)}>
          {visible ? 'Ocultar clave' : 'Mostrar clave'}
        </button>
      )}
    </div>
  )
}

type PropsFormulario = {
  alEnviar: (datos: FormData) => void
  boton: string
  enviando: boolean
  error: Error | null
  children: ReactNode
}

export function Formulario({ alEnviar, boton, enviando, error, children }: PropsFormulario) {
  return (
    <form
      className="space-y-4"
      onSubmit={(evento) => {
        evento.preventDefault()
        alEnviar(new FormData(evento.currentTarget))
      }}
    >
      {children}
      {error && (
        <p role="alert" className="text-aviso">
          {error.message}
        </p>
      )}
      <button type="submit" disabled={enviando} className={ESTILO_BOTON}>
        {boton}
      </button>
    </form>
  )
}
