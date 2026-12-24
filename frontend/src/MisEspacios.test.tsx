import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, test, vi } from 'vitest'
import App from './App'

const DUENA = {
  id: 2,
  nombre: 'Dueña',
  correo: 'd@example.com',
  rol: 'dueno',
  dueno_aprobado: true,
}
const CANCHA = {
  id: 1,
  nombre: 'Cancha deportiva',
  esquema_atributos: {
    superficie: { tipo: 'texto', obligatorio: true, opciones: ['losa', 'grass'] },
    techada: { tipo: 'booleano', obligatorio: false },
  },
}
const ESPACIO = {
  id: 5,
  categoria_id: 1,
  nombre: 'Cancha Uno',
  descripcion: 'Una cancha de prueba',
  distrito: 'Surco',
  direccion: 'Av. Uno 123',
  capacidad: 10,
  precio_hora: '80.00',
  atributos: { superficie: 'losa' },
  servicios: [],
  normas: '',
  estado: 'aprobado',
  fotos: [],
  horarios: [],
  franjas: [],
}

/** Cada clave es "MÉTODO ruta". Lo que falte responde 404. */
function mostrar(ruta: string, extra: Record<string, unknown> = {}) {
  const rutas: Record<string, unknown> = {
    'GET /api/auth/yo': DUENA,
    'GET /api/categorias': [CANCHA],
    'GET /api/mis-espacios': [ESPACIO],
    'GET /api/espacios/5': ESPACIO,
    'GET /api/espacios/5/bloqueos': [],
    ...extra,
  }
  const api = vi.fn(async (url: string, opciones?: RequestInit) => {
    const clave = `${opciones?.method ?? 'GET'} ${url}`
    return clave in rutas
      ? Response.json(rutas[clave])
      : Response.json({ detail: 'No encontrado' }, { status: 404 })
  })
  vi.stubGlobal('fetch', api)
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter initialEntries={[ruta]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  const enviado = (metodo: string, url: string) => {
    const llamada = api.mock.calls.find(([u, o]) => u === url && o?.method === metodo)
    return llamada && llamada[1]!.body
  }
  return enviado
}

const escribir = (etiqueta: string | RegExp, valor: string) =>
  fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } })
const pulsar = (nombre: string) => fireEvent.click(screen.getByRole('button', { name: nombre }))

test('lista los espacios con su estado', async () => {
  mostrar('/mis-espacios')

  expect(await screen.findByRole('link', { name: 'Cancha Uno' })).toBeInTheDocument()
  expect(screen.getByText(/Publicado/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Publicar un espacio' })).toBeInTheDocument()
})

test('un dueño sin aprobar no ve el botón de publicar', async () => {
  mostrar('/mis-espacios', { 'GET /api/auth/yo': { ...DUENA, dueno_aprobado: false } })

  expect(await screen.findByText(/apruebe tu cuenta/)).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Publicar un espacio' })).not.toBeInTheDocument()
})

test('un cliente no entra a la zona del dueño', async () => {
  mostrar('/mis-espacios', { 'GET /api/auth/yo': { ...DUENA, rol: 'cliente' } })

  expect(await screen.findByText(/no tiene acceso/)).toBeInTheDocument()
})

test('publica con los atributos de la categoría', async () => {
  const enviado = mostrar('/mis-espacios/nuevo', { 'POST /api/espacios': ESPACIO })
  await screen.findByLabelText('Nombre del espacio')

  escribir('Nombre del espacio', 'Cancha Uno')
  escribir('Descripción', 'Una cancha de prueba')
  escribir('Distrito', 'Surco')
  escribir('Dirección', 'Av. Uno 123')
  escribir('Capacidad (personas)', '10')
  escribir('Precio por hora (S/)', '80')
  escribir('superficie', 'losa')
  escribir(/^Servicios/, 'wifi, baños, ')
  pulsar('Publicar espacio')

  expect(await screen.findByRole('heading', { name: 'Editar espacio' })).toBeInTheDocument()
  const cuerpo = JSON.parse(String(enviado('POST', '/api/espacios')))
  expect(cuerpo.atributos).toEqual({ superficie: 'losa', techada: false })
  expect(cuerpo.servicios).toEqual(['wifi', 'baños'])
  expect(cuerpo).not.toHaveProperty('estado')
})

test('no deja editar un espacio que no es mío', async () => {
  mostrar('/mis-espacios/9', { 'GET /api/espacios/9': { ...ESPACIO, id: 9 } })

  expect(await screen.findByText(/no está en tu lista/)).toBeInTheDocument()
})

test('guarda el horario de toda la semana', async () => {
  const enviado = mostrar('/mis-espacios/5', { 'PUT /api/espacios/5/horarios': ESPACIO })

  fireEvent.click(await screen.findByRole('button', { name: 'Llenar toda la semana' }))
  pulsar('Guardar horario')

  const horarios = screen.getByRole('region', { name: 'Horario de atención' })
  expect(await within(horarios).findByRole('status')).toHaveTextContent('Guardado')
  const filas = JSON.parse(String(enviado('PUT', '/api/espacios/5/horarios')))
  expect(filas).toHaveLength(7)
  expect(filas[6]).toEqual({ dia_semana: 6, hora_inicio: 8, hora_fin: 22 })
})

test('envía los bloqueos en hora de Lima', async () => {
  const enviado = mostrar('/mis-espacios/5', { 'POST /api/espacios/5/bloqueos': {} })
  await screen.findByLabelText('Inicio del bloqueo')

  escribir('Inicio del bloqueo', '2027-01-10T09:00')
  escribir('Fin del bloqueo', '2027-01-10T12:00')
  pulsar('Bloquear')

  await waitFor(() => expect(enviado('POST', '/api/espacios/5/bloqueos')).toBeDefined())
  const cuerpo = JSON.parse(String(enviado('POST', '/api/espacios/5/bloqueos')))
  expect(cuerpo.inicio).toBe('2027-01-10T09:00:00-05:00')
})

test('sube la foto como archivo y muestra el error del servidor', async () => {
  const enviado = mostrar('/mis-espacios/5')
  const campo = await screen.findByLabelText(/^Agregar foto/)

  const archivo = new File(['x'], 'foto.jpg', { type: 'image/jpeg' })
  fireEvent.change(campo, { target: { files: [archivo] } })

  expect(await screen.findByRole('alert')).toHaveTextContent('No encontrado')
  expect(enviado('POST', '/api/espacios/5/fotos')).toBeInstanceOf(FormData)
})
