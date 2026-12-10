import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import dts from 'vite-plugin-dts'

export default defineConfig({
  build: {
    lib: {
      entry: './src/index.ts',
      formats: ['es', 'cjs'],
      fileName: (format) => `index.${format === 'es' ? 'js' : 'cjs'}`,
    },
    rollupOptions: {
      // Peer dependencies, including subpaths such as react/jsx-runtime:
      // bundling React's JSX runtime would tie elements to one React version.
      external: [/^react($|\/)/, /^react-dom($|\/)/, '@epochflow/core'],
    },
  },
  plugins: [
    react(),
    dts({ exclude: ['**/*.test.ts', '**/*.test.tsx', 'src/test-setup.ts'] }),
  ],
})
