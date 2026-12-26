import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, test, vi } from 'vitest'
import App from './App'

const usuario = (rol: string) => ({
  id: 1,
  nombre: 'Prueba',
  correo: 'p@example.com',
  rol,
  dueno_aprobado: true,
})
const reserva = (cambios: Record<string, unknown> = {}) => ({
  id: 7,
  espacio_id: 5,
  espacio: 'Cancha Uno',
  cliente: 'Ana',
  inicio: '2030-01-05T15:00:00Z',
  fin: '2030-01-05T17:00:00Z',
  estado: 'confirmada',
  precio_total: '160.00',
  vence_en: null,
  presencial: false,
  tiene_comprobante: false,
  motivo_rechazo: null,
  monto_reembolso: null,
  reembolso_si_cancela: '80.00',
  puede_reprogramar: false,
  datos_pago: null,
  metodo: null,
  numero_operacion: null,
  ...cambios,
})
const porPagar = () =>
  reserva({
    estado: 'pendiente_pago',
    vence_en: new Date(Date.now() + 600_000).toISOString(),
    datos_pago: 'Yape 900 000 000',
    reembolso_si_cancela: '0.00',
  })

function mostrar(ruta: string, rol: string, rutas: Record<string, unknown>) {
  const todas: Record<string, unknown> = {
    'GET /api/auth/yo': usuario(rol),
    'GET /api/dueno/datos-pago': { datos_pago: '' },
    'GET /api/mis-espacios': [{ id: 5, nombre: 'Cancha Uno', estado: 'aprobado' }],
    ...rutas,
  }
  const api = vi.fn(async (url: string, opciones?: RequestInit) => {
    const clave = `${opciones?.method ?? 'GET'} ${url}`
    return clave in todas
      ? Response.json(todas[clave])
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
  return (url: string) => api.mock.calls.find(([u, o]) => u === url && o?.method !== 'GET')?.[1]
}

const pulsar = async (nombre: string) =>
  fireEvent.click(await screen.findByRole('button', { name: nombre }))

test('muestra dónde pagar y envía el comprobante como archivo', async () => {
  const envio = mostrar('/mis-reservas', 'cliente', { 'GET /api/reservas': [porPagar()] })
  expect(await screen.findByText(/Yape 900 000 000/)).toBeInTheDocument()

  // jsdom no deja elegir archivos en un campo obligatorio, se envía el formulario directo
  fireEvent.submit(screen.getByLabelText('Número de operación').closest('form')!)

  await waitFor(() => expect(envio('/api/reservas/7/comprobante')).toBeDefined())
  expect(envio('/api/reservas/7/comprobante')!.body).toBeInstanceOf(FormData)
})

test('cancelar pide confirmación e indica la devolución', async () => {
  const envio = mostrar('/mis-reservas', 'cliente', {
    'GET /api/reservas': [reserva()],
    'POST /api/reservas/7/cancelar': reserva(),
  })

  await pulsar('Cancelar reserva')
  expect(screen.getByText('Se te devolverán S/ 80.00.')).toBeInTheDocument()
  expect(envio('/api/reservas/7/cancelar')).toBeUndefined()
  await pulsar('Sí, continuar')

  await waitFor(() => expect(envio('/api/reservas/7/cancelar')).toBeDefined())
})

test('reprograma con la misma duración', async () => {
  const envio = mostrar('/mis-reservas', 'cliente', {
    'GET /api/reservas': [reserva({ puede_reprogramar: true })],
    'POST /api/reservas/7/reprogramar': reserva(),
  })

  await pulsar('Reprogramar')
  fireEvent.change(screen.getByLabelText('Nueva fecha'), { target: { value: '2030-01-08' } })
  fireEvent.change(screen.getByLabelText('Nueva hora de inicio'), { target: { value: '14' } })
  fireEvent.submit(screen.getByLabelText('Nueva fecha').closest('form')!)

  await waitFor(() => expect(envio('/api/reservas/7/reprogramar')).toBeDefined())
  expect(JSON.parse(String(envio('/api/reservas/7/reprogramar')!.body))).toEqual({
    fecha: '2030-01-08',
    hora_inicio: 14,
    hora_fin: 16,
  })
})

const EN_REVISION = reserva({
  estado: 'en_revision',
  tiene_comprobante: true,
  metodo: 'yape',
  numero_operacion: '123456',
})

test('el dueño ve el comprobante y aprueba', async () => {
  const envio = mostrar('/reservas-recibidas', 'dueno', {
    'GET /api/dueno/reservas': [EN_REVISION],
    'POST /api/dueno/reservas/7/aprobar': reserva(),
  })

  expect(await screen.findByAltText('Comprobante de Ana')).toHaveAttribute(
    'src',
    '/api/reservas/7/comprobante',
  )
  await pulsar('Aprobar pago')

  await waitFor(() => expect(envio('/api/dueno/reservas/7/aprobar')).toBeDefined())
})

test('el dueño rechaza con un motivo', async () => {
  const envio = mostrar('/reservas-recibidas', 'dueno', {
    'GET /api/dueno/reservas': [EN_REVISION],
    'POST /api/dueno/reservas/7/rechazar': reserva(),
  })

  fireEvent.change(await screen.findByLabelText('Motivo del rechazo'), {
    target: { value: 'El monto no coincide' },
  })
  await pulsar('Rechazar')

  await waitFor(() => expect(envio('/api/dueno/reservas/7/rechazar')).toBeDefined())
  expect(JSON.parse(String(envio('/api/dueno/reservas/7/rechazar')!.body))).toEqual({
    motivo: 'El monto no coincide',
  })
})

test('un cliente no entra a las reservas recibidas', async () => {
  mostrar('/reservas-recibidas', 'cliente', {})

  expect(await screen.findByText(/no tiene acceso/)).toBeInTheDocument()
})
