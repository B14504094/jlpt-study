/**
 * What is saved for offline use, and when.
 *
 * The service worker saves the app shell and N5 on the first visit (`PRECACHE`). The files of the other levels are
 * saved when a level is first opened, or all at once from Settings (src/lib/offline.ts): this plugin lists them, with
 * their size as downloaded, in `offline.json`.
 */
import { appendFileSync, existsSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import type { Plugin } from 'vite'
import { claimWorker } from '../src/lib/appCopy.ts'

/** Saved on the first visit: the app, the topic pages, N5, and every level's outline and path (Home, the level pages). */
export const PRECACHE = ['*.{js,css,html,svg,png,json}', 'assets/*.{js,css}', 'assets/n5/*.{js,json}', 'assets/n[1-4]/{outline,path}-*.js']

/**
 * A file of a level that is not saved on the first visit; its level. (None: the verbs and adjectives for the drill, which are
 * in the files of the lessons as well: src/data/packs.ts takes them from there when there is no connection.)
 */
export function laterLevel(file: string): string | undefined {
  const m = /^assets\/(n[1-4])\/(?!(?:outline|path|conj)-)[^/]+\.(?:js|json)$/.exec(file)
  return m?.[1].toUpperCase()
}

/** The study buddy's code: one file, saved only in browsers where the buddy is on (src/buddy/offline.ts). */
export const buddyChunkName = (facadeModuleId: string | null) => (facadeModuleId?.replaceAll('\\', '/').endsWith('/src/buddy/index.tsx') ? 'buddy/buddy' : undefined)
/** The cache that src/store/buddy.ts names too: it is there as long as the buddy is on. */
export const BUDDY_CACHE = 'jlpt-buddy'

/**
 * After an update the buddy works without a connection too: a new service worker saves the new file, but only where the
 * buddy is on. (Everybody else asks for nothing.) Has to come after the plugin that writes the service worker.
 */
export function buddyOffline(): Plugin {
  let files: string[] = []
  let dir = ''
  return {
    name: 'buddy-offline',
    apply: 'build',
    configResolved(config) {
      dir = resolve(config.root, config.build.outDir)
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        files = Object.keys(bundle).filter((f) => f.startsWith('assets/buddy/'))
      },
    },
    closeBundle: {
      order: 'post',
      sequential: true,
      handler() {
        const sw = join(dir, 'sw.js')
        const pictures = existsSync(join(dir, 'buddy')) ? readdirSync(join(dir, 'buddy')).map((f) => `buddy/${f}`) : []
        appendFileSync(sw, claimWorker + buddyWorker([...files, ...pictures]))
      },
    },
  }
}
export const buddyWorker = (files: readonly string[]) =>
  `\nself.addEventListener('install',(e)=>e.waitUntil(caches.has('${BUDDY_CACHE}').then((on)=>on&&caches.open('${BUDDY_CACHE}').then((c)=>c.addAll(${JSON.stringify(files)}))).catch(()=>{})))\n`

export function offlineList(): Plugin {
  return {
    name: 'offline-list',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const levels: Record<string, { bytes: number; files: string[] }> = {}
        for (const [file, out] of Object.entries(bundle)) {
          const level = laterLevel(file)
          if (!level) continue
          const l = (levels[level] ??= { bytes: 0, files: [] })
          l.bytes += gzipSync(out.type === 'chunk' ? out.code : out.source).length
          l.files.push(file)
        }
        this.emitFile({ type: 'asset', fileName: 'offline.json', source: JSON.stringify(levels) })
      },
    },
  }
}
