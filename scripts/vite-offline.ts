/**
 * What is saved for offline use, and when.
 *
 * The service worker saves the app shell and N5 on the first visit (`PRECACHE`). The files of the other levels are
 * saved when a level is first opened, or all at once from Settings (src/lib/offline.ts): this plugin lists them, with
 * their size as downloaded, in `offline.json`.
 */
import { gzipSync } from 'node:zlib'
import type { Plugin } from 'vite'

/** Saved on the first visit: the app, the topic pages, N5, and every level's outline and path (Home, the level pages). */
export const PRECACHE = ['*.{js,css,html,svg,png,json}', 'assets/*.{js,css}', 'assets/n5/*.{js,json}', 'assets/n[1-4]/{outline,path}-*.js']

/** A file of a level that is not saved on the first visit; its level. */
export function laterLevel(file: string): string | undefined {
  const m = /^assets\/(n[1-4])\/(?!(?:outline|path)-)[^/]+\.(?:js|json)$/.exec(file)
  return m?.[1].toUpperCase()
}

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
