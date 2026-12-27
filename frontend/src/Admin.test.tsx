import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, test, vi } from 'vitest'
import App from './App'

const sesion = (rol: string) => ({ id: 1, nombre: 'Admin', correo: 'a@example.com', rol })
const DUENO = {
  id: 9,
  nombre: 'Rosa',
  correo: 'rosa@example.com',
  rol: 'dueno',
  dueno_aprobado: false,
  activo: true,
}

function mostrar(ruta: string, rutas: Record<string, unknown>, rol = 'admin') {
  const todas: Record<string, unknown> = { 'GET /api/auth/yo': sesion(rol), ...rutas }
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
  return (metodo: string, url: string) => {
    const llamada = api.mock.calls.find(([u, o]) => u === url && o?.method === metodo)
    return llamada && (llamada[1]!.body ? JSON.parse(String(llamada[1]!.body)) : {})
  }
}

const pulsar = async (nombre: string) =>
  fireEvent.click(await screen.findByRole('button', { name: nombre }))
const escribir = (etiqueta: string | RegExp, valor: string) =>
  fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } })

const USUARIOS = 'GET /api/admin/usuarios?por_aprobar=false'

test('aprueba a un dueño', async () => {
  const enviado = mostrar('/admin', {
    [USUARIOS]: [DUENO],
    'PUT /api/admin/usuarios/9/aprobacion': DUENO,
  })

  await pulsar('Aprobar dueño')

  await waitFor(() =>
    expect(enviado('PUT', '/api/admin/usuarios/9/aprobacion')).toEqual({ aprobado: true }),
  )
})

test('desactivar pide confirmación', async () => {
  const enviado = mostrar('/admin/usuarios', {
    [USUARIOS]: [DUENO],
    'PUT /api/admin/usuarios/9/activo': DUENO,
  })

  await pulsar('Desactivar cuenta')
  expect(enviado('PUT', '/api/admin/usuarios/9/activo')).toBeUndefined()
  await pulsar('Sí, continuar')

  await waitFor(() =>
    expect(enviado('PUT', '/api/admin/usuarios/9/activo')).toEqual({ activo: false }),
  )
})

test('revisa y rechaza un espacio con un motivo', async () => {
  const resumen = { id: 4, nombre: 'Sala Nueva', distrito: 'Lince', estado: 'pendiente' }
  const enviado = mostrar('/admin/espacios', {
    'GET /api/admin/espacios?estado=pendiente': [resumen],
    'GET /api/espacios/4': { ...resumen, fotos: [], direccion: 'Av. Uno', capacidad: 5 },
    'POST /api/admin/espacios/4/rechazar': {},
  })

  await pulsar('Revisar')
  expect(await screen.findByText('No tiene fotos.')).toBeInTheDocument()
  escribir(/^Motivo/, 'Faltan fotos')
  await pulsar('Rechazar')

  await waitFor(() =>
    expect(enviado('POST', '/api/admin/espacios/4/rechazar')).toEqual({ motivo: 'Faltan fotos' }),
  )
})

test('crea una categoría con atributos sin tocar código', async () => {
  const enviado = mostrar('/admin/categorias', {
    'GET /api/admin/categorias': [],
    'POST /api/categorias': {},
  })

  await pulsar('Nueva categoría')
  escribir('Nombre', 'Piscina')
  escribir(/^Identificador/, 'piscina')
  await pulsar('Agregar atributo')
  escribir('Nombre del atributo 1', 'agua')
  escribir('Opciones del atributo 1', 'fría, temperada, ')
  await pulsar('Guardar categoría')

  await waitFor(() => expect(enviado('POST', '/api/categorias')).toBeDefined())
  expect(enviado('POST', '/api/categorias')).toEqual({
    nombre: 'Piscina',
    slug: 'piscina',
    activa: true,
    esquema_atributos: {
      agua: { tipo: 'texto', obligatorio: false, opciones: ['fría', 'temperada'] },
    },
  })
})

test('avisa si dos atributos se llaman igual', async () => {
  const enviado = mostrar('/admin/categorias', { 'GET /api/admin/categorias': [] })

  await pulsar('Nueva categoría')
  escribir('Nombre', 'Piscina')
  escribir(/^Identificador/, 'piscina')
  await pulsar('Agregar atributo')
  await pulsar('Agregar atributo')
  escribir('Nombre del atributo 1', 'agua')
  escribir('Nombre del atributo 2', 'agua')
  await pulsar('Guardar categoría')

  expect(await screen.findByRole('alert')).toHaveTextContent('repetido')
  expect(enviado('POST', '/api/categorias')).toBeUndefined()
})

test('responde un reclamo', async () => {
  const reclamo = {
    id: 2,
    asunto: 'Cobro',
    mensaje: 'No me devolvieron',
    usuario: 'Ana',
    correo: 'ana@example.com',
    creado_en: '2026-12-01T10:00:00Z',
    respuesta: null,
    reserva_id: null,
  }
  const enviado = mostrar('/admin/reclamos', {
    'GET /api/admin/reclamos?abiertos=true': [reclamo],
    'POST /api/admin/reclamos/2/resolver': {},
  })

  fireEvent.change(await screen.findByLabelText('Respuesta'), {
    target: { value: 'Ya se coordinó' },
  })
  await pulsar('Responder y cerrar')

  await waitFor(() =>
    expect(enviado('POST', '/api/admin/reclamos/2/resolver')).toEqual({
      respuesta: 'Ya se coordinó',
    }),
  )
})

test('quien no es administrador no entra', async () => {
  mostrar('/admin', {}, 'dueno')

  expect(await screen.findByText(/no tiene acceso/)).toBeInTheDocument()
})
