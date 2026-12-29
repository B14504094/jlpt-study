import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join } from 'node:path'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
}

/**
 * The built site (dist) on a server of the test's own, which can be the version before an update, refuse files, or be
 * down: Playwright's routes do not reach what a service worker asks for.
 */
export class Site {
  /** Serve a service worker that differs from the build's: once this is false again, the browser finds an update. */
  old = false
  down = false
  /** Answer this file with 429 and these seconds in Retry-After. */
  refuse: (file: string) => number | undefined = () => undefined
  /** Answer this file only when the promise is kept. */
  hold: (file: string) => Promise<void> | undefined = () => undefined
  /** The files asked for, with the time. */
  log: { file: string; at: number }[] = []
  private server: Server

  constructor() {
    this.server = createServer(async (req, res) => {
      if (this.down) return req.socket.destroy()
      const file = decodeURIComponent(new URL(req.url!, 'http://x').pathname).replace(/^\/jlpt-study\//, '') || 'index.html'
      this.log.push({ file, at: Date.now() })
      await this.hold(file)
      const after = this.refuse(file)
      if (after !== undefined) return res.writeHead(429, { 'retry-after': String(after) }).end('Rate limit exceeded')
      const path = join('dist', file)
      if (!existsSync(path) || !statSync(path).isFile()) return res.writeHead(404).end()
      res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-cache' })
      res.end(file === 'sw.js' && this.old ? readFileSync(path, 'utf8') + '\n// the version before\n' : readFileSync(path))
    })
  }
  async start(): Promise<string> {
    await new Promise<void>((ok) => this.server.listen(0, 'localhost', ok))
    return `http://localhost:${(this.server.address() as AddressInfo).port}/jlpt-study/`
  }
  async stop(): Promise<void> {
    this.server.closeAllConnections()
    await new Promise((ok) => this.server.close(ok))
  }
  /** Level files asked for since `at`. */
  data(level: string, at = 0) {
    return this.log.filter((x) => x.at >= at && x.file.startsWith(`assets/${level}/`))
  }
}
