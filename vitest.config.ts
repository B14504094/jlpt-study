import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // The all-levels tests build every level and take several seconds on CI runners.
    testTimeout: 60_000,
  },
})
