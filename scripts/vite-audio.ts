/**
 * The recordings (audio/, made by scripts/audio) are 25,000 files that never change: they stay out of the build. The dev
 * and preview servers answer for them from their folder; the deploy workflow puts the folder beside the built site.
 */
import { createReadStream, existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Connect, Plugin } from 'vite'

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
    configureServer: (server) => void server.middlewares.use(serve),
    configurePreviewServer: (server) => void server.middlewares.use(serve),
  }
}
