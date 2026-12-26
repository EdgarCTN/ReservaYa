import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// Por defecto findBy y waitFor esperan 1 segundo. En Docker sobre Windows, con los
// archivos de prueba en paralelo, la primera pantalla a veces tarda más
configure({ asyncUtilTimeout: 5000 })

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
