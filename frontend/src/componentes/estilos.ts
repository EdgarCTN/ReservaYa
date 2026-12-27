// Clases compartidas. Van aparte para usarlas también en enlaces
const BOTON =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-5 py-2.5 font-bold disabled:cursor-not-allowed disabled:opacity-60'

export const ESTILO_BOTON = `${BOTON} bg-cancha text-white enabled:hover:bg-cancha-oscura [a&]:hover:bg-cancha-oscura`

export const ESTILO_BOTON_SECUNDARIO = `${BOTON} border border-borde-campo bg-superficie text-tinta enabled:hover:bg-cancha-suave [a&]:hover:bg-cancha-suave`

export const ESTILO_BOTON_PELIGRO = `${BOTON} border border-aviso bg-superficie text-aviso enabled:hover:bg-aviso-suave`

export const ESTILO_CONTROL =
  'min-h-11 w-full rounded-control border border-borde-campo bg-superficie px-3 py-2'

export const ESTILO_TARJETA = 'rounded-tarjeta border border-borde bg-superficie'

export const CONTENEDOR = 'mx-auto w-full max-w-6xl px-4 sm:px-6'
