import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { AvisoError } from './Base'
import { ESTILO_BOTON, ESTILO_CONTROL } from './estilos'

const ANCHOS = { estrecho: 'max-w-md', medio: 'max-w-2xl', amplio: 'max-w-6xl' }

type PropsPagina = { titulo: string; ancho?: keyof typeof ANCHOS; children: ReactNode }

export function Pagina({ titulo, ancho = 'estrecho', children }: PropsPagina) {
  return (
    <main className={`mx-auto w-full px-4 py-8 sm:px-6 sm:py-12 ${ANCHOS[ancho]}`}>
      <h1 className="mb-6 text-3xl font-bold tracking-tight">{titulo}</h1>
      {children}
    </main>
  )
}

type PropsCampo = InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; name: string }

export function Campo({ etiqueta, type = 'text', ...resto }: PropsCampo) {
  const [visible, setVisible] = useState(false)
  const esClave = type === 'password'
  const id = useId()

  return (
    <div>
      <label className="mb-1 block font-bold" htmlFor={id}>
        {etiqueta}
      </label>
      <input
        {...resto}
        id={id}
        type={esClave && visible ? 'text' : type}
        required
        className={`${ESTILO_CONTROL} file:mr-3 file:rounded-control file:border-0 file:bg-cancha-suave file:px-3 file:py-1 file:font-bold`}
      />
      {esClave && (
        <button type="button" className="min-h-11 text-cancha underline underline-offset-4" onClick={() => setVisible(!visible)}>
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
  estiloBoton?: string
}

export function Formulario({ alEnviar, boton, enviando, error, children, estiloBoton = ESTILO_BOTON }: PropsFormulario) {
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
        <AvisoError>{error.message}</AvisoError>
      )}
      <button type="submit" disabled={enviando} className={estiloBoton}>
        {boton}
      </button>
    </form>
  )
}
