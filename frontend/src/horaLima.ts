// Perú no usa horario de verano, así que la diferencia con UTC siempre es -05:00.
// El valor de un input datetime-local no trae zona y hay que agregarla
export const desdeLima = (valor: string) => `${valor}:00-05:00`

const formato = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  dateStyle: 'medium',
  timeStyle: 'short',
})
export const enLima = (iso: string) => formato.format(new Date(iso))
