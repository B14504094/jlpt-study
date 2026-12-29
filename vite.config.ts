import { execSync } from 'node:child_process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { recordings } from './scripts/vite-audio.ts'
import { dataChunkName, lessonData } from './scripts/vite-lesson-data.ts'
import { BUDDY_CACHE, buddyChunkName, buddyOffline, offlineList, PRECACHE } from './scripts/vite-offline.ts'
import { zodSlim } from './scripts/vite-zod-slim.ts'

// GitHub Pages serves the site from https://<user>.github.io/jlpt-study/
export const BASE = '/jlpt-study/'
/** The cache of the level files (the same name as in src/lib/offline.ts, which needs a browser). */
const LEVEL_CACHE = 'jlpt-levels'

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
    // vocabulary, grammar and kanji in files of several lessons (fast content pages on a phone, and few files)
    lessonData(import.meta.dirname),
    offlineList(),
    recordings(import.meta.dirname, BASE),
    zodSlim(),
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
        background_color: '#fbfbf9',
        theme_color: '#fbfbf9',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Saved on the first visit: the app shell and N5 (the site uses system fonts, so there are none to cache). The
        // other levels are saved when they are first opened, or all together from Settings (src/lib/offline.ts).
        globPatterns: PRECACHE,
        runtimeCaching: [
          {
            // (.js: also the lessons that a version before the packs saved, one script each.)
            urlPattern: /\/assets\/n[1-4]\/[^/]+\.(?:js|json)$/,
            handler: 'CacheFirst',
            options: { cacheName: LEVEL_CACHE, cacheableResponse: { statuses: [200] }, matchOptions: { ignoreVary: true } },
          },
          {
            // The study buddy, asked for only while it is on.
            urlPattern: /\/(?:assets\/)?buddy\/[^/]+\.(?:js|webp)$/,
            handler: 'CacheFirst',
            options: { cacheName: BUDDY_CACHE, cacheableResponse: { statuses: [200] }, matchOptions: { ignoreVary: true } },
          },
        ],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: 'index.html',
        // The first visit works offline without a reload: the service worker takes over the page that installed it. (An update
        // still waits for the learner: a new service worker is not active before that, lib/pwa.ts.)
        clientsClaim: true,
        cleanupOutdatedCaches: true,
      },
    }),
    buddyOffline(),
  ],
  server: { watch: { ignored: ['**/audio/**'] } },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      // A level's data goes in its own folder (assets/n4/reading-….js): the offline copy is made level by level.
      output: { chunkFileNames: (c) => `assets/${dataChunkName(c.facadeModuleId) ?? buddyChunkName(c.facadeModuleId) ?? '[name]'}-[hash].js` },
    },
  },
})
