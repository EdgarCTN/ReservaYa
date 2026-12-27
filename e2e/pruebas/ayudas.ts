import { test as base, expect, type BrowserContext, type Locator, type Page } from '@playwright/test'

export { expect }

// La misma clave para las cuentas de ejemplo y las que crean las pruebas
export const CLAVE = process.env.CLAVE_E2E ?? ''

export const IMAGEN = {
  name: 'imagen.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFElEQVR4nGMUqQhgwAaYsIoOWgkAsPQA7HvjDaMAAAAASUVORK5CYII=',
    'base64',
  ),
}

/** Cada ventana tiene sus propias cookies: así hay varias personas a la vez. */
export const test = base.extend<{ abrirVentana: () => Promise<Page> }>({
  abrirVentana: async ({ browser }, usar) => {
    const contextos: BrowserContext[] = []
    await usar(async () => {
      const contexto = await browser.newContext()
      contextos.push(contexto)
      return contexto.newPage()
    })
    for (const contexto of contextos) await contexto.close()
  },
})

// Las cuentas nuevas usan example.com: la API no acepta registros con .test
export const sufijo = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 10_000)}`

export async function registrar(pagina: Page, nombre: string, correo: string, publica = false) {
  await pagina.goto('/registro')
  await pagina.getByLabel('Nombre').fill(nombre)
  await pagina.getByLabel('Correo').fill(correo)
  await pagina.getByLabel('Clave (8 caracteres o más)').fill(CLAVE)
  if (publica) await pagina.getByLabel('Quiero publicar mis espacios').check()
  await pagina.getByRole('button', { name: 'Crear cuenta' }).click()
  await expect(pagina.getByRole('heading', { name: 'Mi cuenta' })).toBeVisible()
}

export async function entrar(pagina: Page, correo: string) {
  await pagina.goto('/entrar')
  await pagina.getByLabel('Correo').fill(correo)
  await pagina.getByLabel('Clave', { exact: true }).fill(CLAVE)
  await pagina.getByRole('button', { name: 'Iniciar sesión' }).click()
  await expect(pagina.getByRole('heading', { name: 'Mi cuenta' })).toBeVisible()
}

/** Visible no basta: una imagen rota también ocupa su sitio. */
export async function imagenCargada(imagen: Locator) {
  await imagen.scrollIntoViewIfNeeded()
  await expect
    .poll(() => imagen.evaluate((e) => (e as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0)
}

export function fechaEnLima(dias: number) {
  const fecha = new Date(Date.now() + dias * 86_400_000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(fecha)
}
