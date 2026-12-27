import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './pruebas',
  // Comparten la base y la dueña de ejemplo, así que van de una en una
  workers: 1,
  // Sin reintentos: un fallo intermitente debe verse, no taparse
  retries: 0,
  forbidOnly: !!process.env.CI,
  timeout: 60_000,
  // Docker sobre Windows puede ser lento
  expect: { timeout: 10_000 },
  outputDir: 'resultados/trazas',
  reporter: [['list'], ['html', { outputFolder: 'resultados/informe', open: 'never' }]],
  use: {
    baseURL: 'http://localhost:5173',
    locale: 'es-PE',
    timezoneId: 'America/Lima',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
})
