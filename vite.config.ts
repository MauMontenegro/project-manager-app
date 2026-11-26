import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  // 3000: la URL registrada en la app de Auth0 con la que se prueba en local.
  // IPv4 explícito: por defecto Node escucha solo en ::1 y 127.0.0.1:3000 no responde.
  server: { host: '127.0.0.1', port: 3000, strictPort: true },
})
