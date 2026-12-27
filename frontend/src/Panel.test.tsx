import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, test, vi } from 'vitest'
import App from './App'
import { hoyEnLima, lunesDe, nombreDia, sumarDias } from './horaLima'

const usuario = (rol: string) => ({ id: 1, nombre: 'P', correo: 'p@example.com', rol })

/** Responde según el comienzo de "MÉTODO ruta", así no importan las fechas de hoy. */
function mostrar(ruta: string, rol: string, rutas: Record<string, unknown>) {
  const todas: [string, unknown][] = Object.entries({
    'GET /api/auth/yo': usuario(rol),
    'GET /api/mis-espacios': [],
    ...rutas,
  })
  const api = vi.fn(async (url: string, opciones?: RequestInit) => {
    const clave = `${opciones?.method ?? 'GET'} ${url}`
    const hallada = todas.find(([r]) => clave === r || clave.startsWith(`${r}?`))
    return hallada
      ? Response.json(hallada[1])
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
  return api
}

const cuerpo = (api: ReturnType<typeof mostrar>, url: string) => {
  const llamada = api.mock.calls.find(([u, o]) => u === url && o?.method === 'POST')
  return llamada && JSON.parse(String(llamada[1]!.body))
}

test('el calendario agrupa por día y cambia de semana', async () => {
  const lunes = lunesDe(hoyEnLima())
  const api = mostrar('/calendario', 'dueno', {
    'GET /api/dueno/calendario': [
      {
        tipo: 'reserva',
        id: 1,
        espacio: 'Cancha Uno',
        inicio: `${lunes}T15:00:00Z`,
        fin: `${lunes}T17:00:00Z`,
        titulo: 'Ana',
      },
    ],
  })

  const dia = await screen.findByRole('region', { name: nombreDia(lunes) })
  expect(within(dia).getByText(/10:00 a 12:00, Cancha Uno: Ana/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Semana siguiente' }))

  const desde = sumarDias(lunes, 7)
  const esperado = `/api/dueno/calendario?desde=${desde}&hasta=${sumarDias(desde, 6)}`
  await waitFor(() => expect(api.mock.calls.map(([u]) => u)).toContain(esperado))
})

test('el reporte muestra cada espacio y el total', async () => {
  const cifras = {
    reservas: 3,
    horas_reservadas: 6,
    horas_disponibles: 40,
    ocupacion: 15,
    ingresos: '540.00',
  }
  mostrar('/reportes', 'dueno', {
    'GET /api/dueno/reportes': {
      total: cifras,
      espacios: [{ ...cifras, espacio_id: 1, espacio: 'Cancha Uno' }],
    },
  })

  expect(await screen.findByRole('row', { name: /Cancha Uno.*15%.*540\.00/ })).toBeInTheDocument()
  expect(screen.getByRole('row', { name: /Total/ })).toBeInTheDocument()
})

test('califica una reserva ya usada', async () => {
  const api = mostrar('/mis-reservas', 'cliente', {
    'GET /api/reservas': [
      {
        id: 7,
        espacio_id: 5,
        espacio: 'Cancha Uno',
        inicio: '2026-01-05T15:00:00Z',
        fin: '2026-01-05T17:00:00Z',
        estado: 'confirmada',
        precio_total: '160.00',
        puede_calificar: true,
        puntuacion: null,
      },
    ],
    'POST /api/reservas/7/calificacion': {},
  })

  fireEvent.change(await screen.findByLabelText(/^Puntuación/), { target: { value: '4' } })
  fireEvent.click(screen.getByRole('button', { name: 'Calificar' }))

  await waitFor(() =>
    expect(cuerpo(api, '/api/reservas/7/calificacion')).toEqual({ puntuacion: 4, comentario: '' }),
  )
})

test('la ficha muestra las opiniones', async () => {
  mostrar('/espacios/5', 'cliente', {
    'GET /api/espacios/5': { id: 5, nombre: 'Cancha Uno', fotos: [], servicios: [] },
    'GET /api/espacios/5/disponibilidad': { horas: [] },
    'GET /api/espacios/5/calificaciones': {
      promedio: 4.5,
      total: 2,
      opiniones: [{ autor: 'Ana', puntuacion: 5, comentario: 'Muy limpia', creado_en: '' }],
    },
  })

  expect(await screen.findByText('4.5 de 5 (2 en total)')).toBeInTheDocument()
  expect(screen.getByText('Muy limpia')).toBeInTheDocument()
})

test('envía un reclamo sobre una reserva', async () => {
  const api = mostrar('/reclamos?reserva=7', 'cliente', {
    'GET /api/reclamos': [],
    'POST /api/reclamos': {},
  })

  fireEvent.change(await screen.findByLabelText('Asunto'), { target: { value: 'Cobro' } })
  fireEvent.change(screen.getByLabelText('¿Qué pasó?'), {
    target: { value: 'No me devolvieron el dinero' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Enviar reclamo' }))

  expect(await screen.findByRole('status')).toHaveTextContent('Recibimos tu reclamo')
  expect(cuerpo(api, '/api/reclamos').reserva_id).toBe(7)
})

test('un cliente no ve los reportes', async () => {
  mostrar('/reportes', 'cliente', {})

  expect(await screen.findByText(/no tiene acceso/)).toBeInTheDocument()
})
