import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Quando estás a desenvolver (npm run dev), os pedidos à API e às imagens
    // são enviados para o servidor, que tem de estar a correr (npm run servidor).
    proxy: {
      '/api': 'http://localhost:3000',
      '/uploads': 'http://localhost:3000',
    },
  },
})
