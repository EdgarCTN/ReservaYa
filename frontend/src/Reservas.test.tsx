import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, test, vi } from 'vitest'
import App from './App'
import { hoyEnLima } from './horaLima'

const CLIENTE = { id: 3, nombre: 'Ana', correo: 'a@example.com', rol: 'cliente' }
const ESPACIO = {
  id: 5,
  nombre: 'Cancha Uno',
  distrito: 'Surco',
  direccion: 'Av. Uno 123',
  capacidad: 10,
  descripcion: 'Una cancha de prueba',
  servicios: [],
  normas: '',
  fotos: [],
}
const RESULTADO = { ...ESPACIO, precio_hora: '80.00', foto: null, precio_total: null }
const HORAS = [10, 11, 15].map((hora) => ({ hora, precio: '80.00' }))
const reserva = (id: number, vence: number) => ({
  id,
  espacio_id: 5,
  espacio: 'Cancha Uno',
  inicio: '2030-01-05T15:00:00Z',
  fin: '2030-01-05T17:00:00Z',
  estado: 'pendiente_pago',
  precio_total: '160.00',
  vence_en: new Date(Date.now() + vence).toISOString(),
})

function mostrar(ruta: string, extra: Record<string, () => Response> = {}) {
  const ok = (datos: unknown) => () => Response.json(datos)
  const rutas: Record<string, () => Response> = {
    'GET /api/auth/yo': ok(CLIENTE),
    'GET /api/categorias': ok([]),
    'GET /api/distritos': ok(['Surco']),
    'GET /api/espacios/5': ok(ESPACIO),
    'GET /api/espacios/5/disponibilidad?fecha=2030-01-05': ok({ horas: HORAS }),
    'GET /api/reservas': ok([]),
    ...extra,
  }
  const api = vi.fn(async (url: string, opciones?: RequestInit) => {
    const clave = `${opciones?.method ?? 'GET'} ${url}`
    if (clave in rutas) return rutas[clave]()
    if (url.startsWith('/api/espacios?')) {
      return Response.json({ total: 1, por_pagina: 12, resultados: [RESULTADO] })
    }
    return Response.json({ detail: 'No encontrado' }, { status: 404 })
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
  return api
}

const boton = (nombre: string | RegExp) => screen.findByRole('button', { name: nombre })

test('busca con los filtros de la URL', async () => {
  const api = mostrar('/buscar?distrito=Surco&capacidad=8')

  expect(await screen.findByRole('link', { name: 'Cancha Uno' })).toBeInTheDocument()
  expect(api.mock.calls.map(([u]) => u)).toContain('/api/espacios?distrito=Surco&capacidad=8')
})

test('al buscar por hora sin fecha usa la de hoy', async () => {
  const api = mostrar('/buscar')
  await screen.findByRole('option', { name: 'Surco' })

  fireEvent.change(screen.getByLabelText('Hora'), { target: { value: '10' } })
  fireEvent.click(screen.getByRole('button', { name: 'Buscar' }))

  const esperado = `/api/espacios?hora=10&duracion=1&fecha=${hoyEnLima()}`
  await waitFor(() => expect(api.mock.calls.map(([u]) => u)).toContain(esperado))
})

test('reserva dos horas seguidas y va a mis reservas', async () => {
  const api = mostrar('/espacios/5?fecha=2030-01-05', {
    'POST /api/reservas': () => Response.json({}, { status: 201 }),
  })

  fireEvent.click(await boton(/^10:00/))
  fireEvent.click(await boton(/^11:00/))
  expect(screen.getByText(/Total: S\/\s*160.00/)).toBeInTheDocument()
  fireEvent.click(await boton('Reservar'))

  expect(await screen.findByRole('heading', { name: 'Mis reservas' })).toBeInTheDocument()
  const envio = api.mock.calls.find(([, o]) => o?.method === 'POST')!
  expect(JSON.parse(String(envio[1]!.body))).toEqual({
    espacio_id: 5,
    fecha: '2030-01-05',
    hora_inicio: 10,
    hora_fin: 12,
  })
})

test('una hora separada empieza otra selección', async () => {
  mostrar('/espacios/5?fecha=2030-01-05')

  fireEvent.click(await boton(/^10:00/))
  fireEvent.click(await boton(/^15:00/))

  expect(await boton(/^10:00/)).toHaveAttribute('aria-pressed', 'false')
  expect(await boton(/^15:00/)).toHaveAttribute('aria-pressed', 'true')
})

test('muestra por qué no se pudo reservar', async () => {
  mostrar('/espacios/5?fecha=2030-01-05', {
    'POST /api/reservas': () =>
      Response.json({ detail: 'Ese horario ya no está disponible' }, { status: 409 }),
  })

  fireEvent.click(await boton(/^10:00/))
  fireEvent.click(await boton('Reservar'))

  expect(await screen.findByRole('alert')).toHaveTextContent('ya no está disponible')
})

test('un visitante debe iniciar sesión para reservar', async () => {
  mostrar('/espacios/5?fecha=2030-01-05', {
    'GET /api/auth/yo': () => Response.json({ detail: 'x' }, { status: 401 }),
  })

  expect(
    await screen.findByRole('link', { name: 'Inicia sesión para reservar' }),
  ).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Reservar' })).not.toBeInTheDocument()
})

test('muestra la cuenta regresiva y las que ya vencieron', async () => {
  mostrar('/mis-reservas', {
    'GET /api/reservas': () => Response.json([reserva(1, 600_500), reserva(2, -1000)]),
  })

  expect(await screen.findByText(/Te quedan (10:00|9:5\d)/)).toBeInTheDocument()
  expect(screen.getByText(/Vencida/)).toBeInTheDocument()
})
