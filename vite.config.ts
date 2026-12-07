/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { lessonData } from './scripts/vite-lesson-data.ts'

// GitHub Pages serves the site from https://<user>.github.io/jlpt-study/
export const BASE = '/jlpt-study/'

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    tailwindcss(),
    // vocabulary, grammar and kanji as one chunk per lesson (fast content pages on a phone)
    lessonData(import.meta.dirname),
    VitePWA({
      // 'prompt': an update is applied only when the learner presses the Update button (src/lib/pwa.ts),
      // never by itself in the middle of a test.
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'JLPT Study · 日本語 N5–N1',
        short_name: 'JLPT Study',
        description: 'Vocabulary, grammar, exercises and checkpoint tests for JLPT N5–N1.',
        lang: 'en',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#4338ca',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // App shell and lesson data are precached (the site uses system fonts, so there are none to cache).
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  // The all-levels tests build every level and take several seconds on CI runners.
  test: { testTimeout: 60_000 },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
  },
})
