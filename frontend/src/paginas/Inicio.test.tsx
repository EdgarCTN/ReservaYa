import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, test, vi } from 'vitest'
import Inicio from './Inicio'

function mostrar(respuesta: Response) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta))
  // Sin reintentos para que la prueba del error no tenga que esperar
  const cliente = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
  render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter>
        <Inicio />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

test('avisa cuando el servidor responde', async () => {
  mostrar(Response.json({ estado: 'ok', servicio: 'ReservaYa' }))

  expect(await screen.findByText('Servidor conectado')).toBeInTheDocument()
})

test('explica qué hacer si el servidor falla', async () => {
  mostrar(new Response(null, { status: 500 }))

  expect(await screen.findByText(/No hay conexión/)).toBeInTheDocument()
})
