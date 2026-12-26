import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: { '/api': process.env.PROXY_API ?? 'http://localhost:8000' },
    // En Windows, Docker no avisa los cambios de archivos, así que Vite tiene que revisarlos
    watch: { usePolling: true, interval: 300 },
  },
  test: { environment: 'jsdom', setupFiles: './src/pruebas.ts', testTimeout: 20_000 },
})
