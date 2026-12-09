/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite'
import { configDefaults } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { pluginPagamento } from './server/pluginPagamento.ts'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Modo e2e: o .env NÃO é lido (o E2E nunca fala com o Stripe). Sem prefixo VITE_: nada disto vai ao navegador.
  const env = mode === 'e2e' ? {} : loadEnv(mode, process.cwd(), 'STRIPE_')
  return {
    plugins: [react(), pluginPagamento({ modo: mode, env })],
    server: { port: 3100, strictPort: true, cors: false }, // PL-1: sem o CORS do Vite na frente do plugin
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./tests/unit/setup.ts'],
      include: ['tests/unit/**/*.{test,spec}.?(c|m)[jt]s?(x)', 'tests/server/**/*.test.ts'],
      exclude: configDefaults.exclude,
    },
  }
})
