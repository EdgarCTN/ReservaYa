import {
  entrar,
  expect,
  fechaEnLima,
  IMAGEN,
  imagenCargada,
  registrar,
  sufijo,
  test,
} from './ayudas'

test('un cliente reserva y paga, y el dueño aprueba', async ({ abrirVentana }) => {
  const id = sufijo()
  const nombre = `Cliente ${id}`
  // Los datos de ejemplo ya ocupan horas de mañana
  const fecha = fechaEnLima(3)

  const cliente = await abrirVentana()
  await registrar(cliente, nombre, `cliente-${id}@example.com`)

  await cliente.goto('/buscar')
  await cliente.getByRole('link', { name: 'Cancha Los Álamos' }).click()
  await cliente.getByLabel('Fecha de la reserva').fill(fecha)

  // Se toman las dos primeras horas libres, así la prueba se puede repetir
  const horas = cliente.getByRole('button', { name: /^\d{2}:00/ })
  await expect(horas.first()).toBeVisible()
  const desde = Number((await horas.first().innerText()).slice(0, 2))
  const hora = (h: number) => `${String(h).padStart(2, '0')}:00`
  const boton = (h: number) => ({ name: new RegExp(`^${hora(h)}`) })

  await cliente.getByRole('button', boton(desde)).click()
  await cliente.getByRole('button', boton(desde + 1)).click()
  await expect(cliente.getByText(`De ${hora(desde)} a ${hora(desde + 2)}. Total: S/`)).toBeVisible()
  const ficha = cliente.url()
  await cliente.getByRole('button', { name: 'Reservar' }).click()

  await expect(cliente.getByRole('heading', { name: 'Mis reservas' })).toBeVisible()
  const propia = cliente.getByRole('listitem').filter({ hasText: 'Cancha Los Álamos' })
  await expect(propia.getByText('Pendiente de pago')).toBeVisible()
  await propia.getByLabel('Número de operación').fill('OP123456')
  await propia.getByLabel('Captura del comprobante').setInputFiles(IMAGEN)
  await propia.getByRole('button', { name: 'Enviar comprobante' }).click()
  await expect(propia.getByText('Comprobante en revisión')).toBeVisible()

  const duena = await abrirVentana()
  await entrar(duena, 'duena@ejemplo.test')
  await duena.goto('/reservas-recibidas')
  const recibida = duena.getByRole('listitem').filter({ hasText: nombre })
  // El comprobante es privado: la dueña debe poder verlo a través de la API
  await imagenCargada(recibida.getByAltText(`Comprobante de ${nombre}`))
  await recibida.getByRole('button', { name: 'Aprobar pago' }).click()
  await expect(recibida.getByText('Confirmada')).toBeVisible()

  await cliente.reload()
  await expect(propia.getByText('Confirmada')).toBeVisible()

  // Las horas confirmadas ya no se ofrecen a nadie más
  const visitante = await abrirVentana()
  await visitante.goto(ficha)
  await expect(visitante.getByRole('button', boton(desde + 2))).toBeVisible()
  await expect(visitante.getByRole('button', boton(desde))).toHaveCount(0)
  await expect(visitante.getByRole('button', boton(desde + 1))).toHaveCount(0)
})
