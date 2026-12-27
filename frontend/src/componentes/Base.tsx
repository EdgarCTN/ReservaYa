import { useId } from 'react'
import type { HTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { ESTILO_CONTROL, ESTILO_TARJETA } from './estilos'

type PropsSelector = SelectHTMLAttributes<HTMLSelectElement> & { etiqueta: string; name: string }

export function Selector({ etiqueta, children, ...resto }: PropsSelector) {
  const generado = useId()
  const id = resto.id ?? generado
  return (
    <div>
      <label className="mb-1 block font-bold" htmlFor={id}>
        {etiqueta}
      </label>
      <select {...resto} id={id} className={ESTILO_CONTROL}>
        {children}
      </select>
    </div>
  )
}

type PropsEntrada = InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; name: string }

// Como Campo, pero sin ser obligatorio
export function Entrada({ etiqueta, ...resto }: PropsEntrada) {
  const generado = useId()
  const id = resto.id ?? generado
  return (
    <div>
      <label className="mb-1 block font-bold" htmlFor={id}>
        {etiqueta}
      </label>
      <input {...resto} id={id} className={ESTILO_CONTROL} />
    </div>
  )
}

type PropsArea = TextareaHTMLAttributes<HTMLTextAreaElement> & { etiqueta: string; name: string }

export function AreaTexto({ etiqueta, ...resto }: PropsArea) {
  const generado = useId()
  const id = resto.id ?? generado
  return (
    <div>
      <label className="mb-1 block font-bold" htmlFor={id}>
        {etiqueta}
      </label>
      <textarea {...resto} id={id} className={ESTILO_CONTROL} />
    </div>
  )
}

export function Exito({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="rounded-control bg-cancha-suave px-4 py-3 text-cancha-oscura">
      {children}
    </p>
  )
}

export function Tarjeta({ className = '', ...resto }: HTMLAttributes<HTMLDivElement>) {
  return <div {...resto} className={`${ESTILO_TARJETA} p-5 ${className}`} />
}

const TONOS = {
  bien: 'bg-cancha-suave text-cancha-oscura',
  pendiente: 'bg-ambar-suave text-ambar',
  mal: 'bg-aviso-suave text-aviso',
  neutro: 'bg-borde/60 text-tinta',
}

// El texto siempre dice el estado; el color solo lo refuerza
export function Etiqueta({ tono, children }: { tono: keyof typeof TONOS; children: ReactNode }) {
  return (
    <span className={`inline-block rounded-full px-3 py-0.5 text-sm font-bold ${TONOS[tono]}`}>
      {children}
    </span>
  )
}

export function EstadoVacio({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="rounded-tarjeta border border-dashed border-borde-campo px-6 py-10 text-center">
      <p className="text-lg font-bold">{titulo}</p>
      {children && <div className="mt-2 text-suave">{children}</div>}
    </div>
  )
}

// Sin role="status": las pantallas ya lo usan para confirmar acciones
export function Cargando({ texto = 'Cargando' }: { texto?: string }) {
  return (
    <p aria-busy="true" className="py-6 text-suave">
      {texto}
    </p>
  )
}

export function Esqueleto({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-control bg-borde motion-safe:animate-pulse ${className}`}
    />
  )
}

export function AvisoError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-control bg-aviso-suave px-4 py-3 text-aviso">
      {children}
    </p>
  )
}
