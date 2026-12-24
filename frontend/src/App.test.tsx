import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, test, vi } from 'vitest'
import App from './App'
import { RutaProtegida } from './componentes/Rutas'

const ANA = {
  id: 1,
  nombre: 'Ana Prueba',
  correo: 'ana@example.com',
  rol: 'cliente',
  dueno_aprobado: false,
}
const VISITANTE = () => Response.json({ detail: 'Inicia sesión' }, { status: 401 })

/** Simula la API: cada ruta tiene su respuesta y el resto contesta como visitante. */
function simularApi(rutas: Record<string, () => Response> = {}) {
  const simulado = vi.fn(async (url: string, _opciones?: RequestInit) =>
    (rutas[url] ?? VISITANTE)(),
  )
  vi.stubGlobal('fetch', simulado)
  return simulado
}

function mostrar(ruta: string, contenido = <App />) {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter initialEntries={[ruta]}>{contenido}</MemoryRouter>
    </QueryClientProvider>,
  )
}

/** Como el servidor real: /yo cambia al entrar y al salir. */
function simularSesion(abierta = false) {
  const responder = (nueva: boolean, respuesta: () => Response) => () => {
    abierta = nueva
    return respuesta()
  }
  return simularApi({
    '/api/auth/yo': () => (abierta ? Response.json(ANA) : VISITANTE()),
    '/api/auth/login': responder(true, () => Response.json(ANA)),
    '/api/auth/registro': responder(true, () => Response.json(ANA, { status: 201 })),
    '/api/auth/logout': responder(false, () => new Response(null, { status: 204 })),
  })
}

const escribir = (etiqueta: string | RegExp, valor: string) =>
  fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } })
const pulsar = (nombre: string) => fireEvent.click(screen.getByRole('button', { name: nombre }))

test('pide iniciar sesión y luego vuelve a la página buscada', async () => {
  simularSesion()
  mostrar('/cuenta')
  await screen.findByRole('heading', { name: 'Iniciar sesión' })

  escribir('Correo', ANA.correo)
  escribir('Clave', 'clave-segura-1')
  pulsar('Iniciar sesión')

  expect(await screen.findByRole('heading', { name: 'Mi cuenta' })).toBeInTheDocument()
})

test('muestra el error del servidor al entrar', async () => {
  simularApi({
    '/api/auth/login': () =>
      Response.json({ detail: 'Correo o clave incorrectos' }, { status: 401 }),
  })
  mostrar('/entrar')

  escribir('Correo', ANA.correo)
  escribir('Clave', 'mala')
  pulsar('Iniciar sesión')

  expect(await screen.findByRole('alert')).toHaveTextContent('Correo o clave incorrectos')
})

test('el registro no envía ningún rol', async () => {
  const api = simularSesion()
  mostrar('/registro')

  escribir('Nombre', ANA.nombre)
  escribir('Correo', ANA.correo)
  escribir(/^Clave/, 'clave-segura-1')
  fireEvent.click(screen.getByLabelText('Quiero publicar mis espacios'))
  pulsar('Crear cuenta')
  await screen.findByRole('heading', { name: 'Mi cuenta' })

  const envio = api.mock.calls.find(([url]) => url === '/api/auth/registro')!
  expect(JSON.parse(String(envio[1]!.body))).toEqual({
    nombre: ANA.nombre,
    correo: ANA.correo,
    clave: 'clave-segura-1',
    quiere_publicar: true,
  })
})

test('cerrar sesión lleva al inicio', async () => {
  simularSesion(true)
  mostrar('/cuenta')

  fireEvent.click(await screen.findByRole('button', { name: 'Cerrar sesión' }))

  expect(await screen.findByRole('link', { name: 'Crear cuenta' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: /Alquila/ })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Iniciar sesión' })).not.toBeInTheDocument()
})

test('restablecer envía el código que viene en el enlace', async () => {
  const api = simularApi({
    '/api/auth/restablecer': () => Response.json({ mensaje: 'Tu clave se cambió' }),
  })
  mostrar('/restablecer#codigo-123')

  escribir(/^Clave nueva/, 'clave-nueva-22')
  pulsar('Cambiar clave')
  await screen.findByRole('status')

  const envio = api.mock.calls.find(([url]) => url === '/api/auth/restablecer')!
  expect(JSON.parse(String(envio[1]!.body))).toEqual({
    token: 'codigo-123',
    clave: 'clave-nueva-22',
  })
})

test('un rol sin permiso no ve la página', async () => {
  simularApi({ '/api/auth/yo': () => Response.json(ANA) })
  mostrar(
    '/admin',
    <Routes>
      <Route element={<RutaProtegida roles={['admin']} />}>
        <Route path="admin" element={<p>Panel privado</p>} />
      </Route>
    </Routes>,
  )

  expect(await screen.findByText(/no tiene acceso/)).toBeInTheDocument()
  expect(screen.queryByText('Panel privado')).not.toBeInTheDocument()
})
