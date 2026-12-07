import { execSync } from 'node:child_process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { lessonData } from './scripts/vite-lesson-data.ts'

// GitHub Pages serves the site from https://<user>.github.io/jlpt-study/
export const BASE = '/jlpt-study/'

// The build's commit and time, shown in Settings and About (src/lib/version.ts). On GitHub Actions the
// checkout is clean and GITHUB_SHA is the deployed commit; a local build with uncommitted changes gets a "+".
const git = (args: string) => {
  try {
    return execSync(`git ${args}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return ''
  }
}
const commit = (process.env.GITHUB_SHA ?? git('rev-parse HEAD')).slice(0, 7)
const dirty = !process.env.GITHUB_SHA && git('status --porcelain --untracked-files=no') !== ''
const BUILD_COMMIT = commit ? commit + (dirty ? '+' : '') : 'dev'

export default defineConfig({
  base: BASE,
  define: {
    __BUILD_COMMIT__: JSON.stringify(BUILD_COMMIT),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    tailwindcss(),
    // vocabulary, grammar and kanji as one chunk per lesson (fast content pages on a phone)
    lessonData(import.meta.dirname),
    VitePWA({
      // 'prompt': an update is applied only when the learner presses the Update button (src/lib/pwa.ts),
      // never by itself in the middle of a test.
      registerType: 'prompt',
      // The workbox globPatterns below already pick up the icons (and the plugin adds the manifest); listing them here too
      // put six files in the precache twice.
      includeManifestIcons: false,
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
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
  },
})
