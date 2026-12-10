import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    // e2e/ holds Playwright specs, which Vitest must not pick up.
    include: ['server/**/*.test.ts', 'src/**/*.test.ts'],
  },
})
