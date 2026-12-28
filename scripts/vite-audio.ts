/**
 * The recordings (audio/, made by scripts/audio) are 25,000 files that never change: they stay out of the build. The dev
 * and preview servers answer for them from their folder; the deploy workflow puts the folder beside the built site.
 * Which of them have a new name (src/data/retakes.json) goes into the build in a short form: `virtual:retakes`.
 */
import { createReadStream, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Connect, Plugin } from 'vite'
import { packTakes } from '../src/lib/recordings.ts'

const RETAKES = 'virtual:retakes'

export function recordings(root: string, base: string): Plugin {
  const serve: Connect.NextHandleFunction = (req, res, next) => {
    const path = (req.url ?? '').split('?')[0]
    if (!path.startsWith(`${base}audio/`)) return next()
    const file = path.slice(base.length)
    if (!/^audio\/\w\/\w+\.mp3$/.test(file) || !existsSync(join(root, file))) {
      res.statusCode = 404
      return void res.end()
    }
    res.setHeader('Content-Type', 'audio/mpeg')
    createReadStream(join(root, file)).pipe(res)
  }
  return {
    name: 'recordings',
    resolveId: (id) => (id === RETAKES ? `\0${RETAKES}` : undefined),
    load(id) {
      if (id !== `\0${RETAKES}`) return
      const file = join(root, 'src/data/retakes.json')
      this.addWatchFile(file)
      return `export const packed = ${JSON.stringify(packTakes(JSON.parse(readFileSync(file, 'utf8')) as Record<string, number>))}`
    },
    configureServer: (server) => void server.middlewares.use(serve),
    configurePreviewServer: (server) => void server.middlewares.use(serve),
  }
}
