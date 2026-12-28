import { defineConfig } from 'vitest/config'
import { recordings } from './scripts/vite-audio.ts'
import { lessonData } from './scripts/vite-lesson-data.ts'

export default defineConfig({
  // The pages' data (virtual:lesson-data), for the tests that render components.
  plugins: [lessonData(import.meta.dirname), recordings(import.meta.dirname, '/')],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // The all-levels tests build every level and take several seconds on CI runners.
    testTimeout: 60_000,
  },
})
