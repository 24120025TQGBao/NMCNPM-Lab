import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
export default defineConfig({
  cacheDir: 'node_modules/.vite-new',
  plugins: [react(), tailwindcss()],
  test: { environment: 'jsdom', setupFiles: './src/test/setup.js', globals: false },
  server: { proxy: { '/api': 'http://localhost:3000' } },
})
