import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { trpcPlugin } from './server/trpcPlugin'

export default defineConfig({
  plugins: [react(), trpcPlugin()],
  server: {
    port: 3000,
  },
  preview: {
    port: 3000,
  },
})
