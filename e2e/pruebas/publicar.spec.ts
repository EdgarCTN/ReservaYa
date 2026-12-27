import { entrar, expect, IMAGEN, imagenCargada, registrar, sufijo, test } from './ayudas'

test('un dueño nuevo publica un espacio y aparece en la búsqueda', async ({ abrirVentana }) => {
  const id = sufijo()
  const correo = `dueno-${id}@example.com`
  const nombre = `Sala ${id}`
  // Un distrito propio permite encontrar solo este espacio
  const distrito = `Distrito ${id}`

  const dueno = await abrirVentana()
  await registrar(dueno, `Dueño ${id}`, correo, true)
  await dueno.goto('/mis-espacios')
  await expect(dueno.getByText('cuando un administrador apruebe')).toBeVisible()

  const admin = await abrirVentana()
  await entrar(admin, 'admin@ejemplo.test')
  await admin.goto('/admin/usuarios')
  await admin.getByLabel('Buscar por nombre o correo').fill(correo)
  const usuario = admin.getByRole('listitem').filter({ hasText: correo })
  await usuario.getByRole('button', { name: 'Aprobar dueño' }).click()
  await expect(usuario.getByRole('button', { name: 'Quitar aprobación' })).toBeVisible()

  await dueno.goto('/mis-espacios')
  await dueno.getByRole('link', { name: 'Publicar un espacio' }).click()
  await dueno.getByLabel('Categoría').selectOption({ label: 'Sala de reuniones' })
  await dueno.getByLabel('Nombre del espacio').fill(nombre)
  await dueno.getByLabel('Descripción').fill('Sala creada por las pruebas automáticas.')
  await dueno.getByLabel('Distrito').fill(distrito)
  await dueno.getByLabel('Dirección').fill('Av. de Prueba 456')
  await dueno.getByLabel('Capacidad (personas)').fill('8')
  await dueno.getByLabel('Precio por hora (S/)').fill('35')
  await dueno.getByRole('button', { name: 'Publicar espacio' }).click()
  await expect(dueno.getByRole('heading', { name: 'Editar espacio' })).toBeVisible()

  await dueno.getByLabel('Agregar foto').setInputFiles(IMAGEN)
  await imagenCargada(dueno.getByAltText(`Foto 1 de ${nombre}`))

  const horario = dueno.getByRole('region', { name: 'Horario de atención' })
  await horario.getByRole('button', { name: 'Llenar toda la semana' }).click()
  await horario.getByRole('button', { name: 'Guardar horario' }).click()
  await expect(horario.getByRole('status')).toHaveText('Guardado')

  await admin.goto('/admin/espacios')
  const pendiente = admin.getByRole('listitem').filter({ hasText: nombre })
  await pendiente.getByRole('button', { name: 'Revisar' }).click()
  await pendiente.getByRole('button', { name: 'Aprobar espacio' }).click()
  // La lista muestra solo los pendientes, así que desaparece
  await expect(pendiente).toHaveCount(0)

  const visitante = await abrirVentana()
  await visitante.goto('/buscar')
  // El formulario se vuelve a crear cuando llegan las opciones. Hay que esperar ambas listas
  const categorias = visitante.getByRole('combobox', { name: 'Categoría' })
  const distritos = visitante.getByRole('combobox', { name: 'Distrito' })
  await expect(categorias.locator('option', { hasText: 'Cancha deportiva' })).toBeAttached()
  await expect(distritos.locator('option', { hasText: distrito })).toBeAttached()
  await distritos.selectOption(distrito)
  await visitante.getByRole('button', { name: 'Buscar' }).click()
  await expect(visitante.getByRole('link', { name: nombre })).toBeVisible()
})
