// Perú no usa horario de verano, así que la diferencia con UTC siempre es -05:00.
// El valor de un input datetime-local no trae zona y hay que agregarla
export const desdeLima = (valor: string) => `${valor}:00-05:00`

const formato = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  dateStyle: 'medium',
  timeStyle: 'short',
})
export const enLima = (iso: string) => formato.format(new Date(iso))

// en-CA escribe las fechas como AAAA-MM-DD, el formato que usan los inputs y la API
export const hoyEnLima = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date())

export const sumarDias = (fecha: string, dias: number) =>
  new Date(Date.parse(fecha) + dias * 86_400_000).toISOString().slice(0, 10)

export const textoHora = (h: number) => `${String(h).padStart(2, '0')}:00`

const soloHora = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
export const horaEnLima = (iso: string) => soloHora.format(new Date(iso))

export const lunesDe = (fecha: string) => {
  // getUTCDay: 0 es domingo. Se corre para que la semana empiece en lunes
  const dia = new Date(`${fecha}T00:00:00Z`).getUTCDay()
  return sumarDias(fecha, -((dia + 6) % 7))
}

export const nombreDia = (fecha: string) =>
  new Intl.DateTimeFormat('es-PE', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(fecha))
