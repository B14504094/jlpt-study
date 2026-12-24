import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LoadEnv } from '../src/lib/loadFile.ts'

// GitHub Pages answers 429 to a visitor who asked for hundreds of files, and a phone loses its connection for a moment.
// A file that does not come is asked for again up to three times, after a longer wait each time.

let m: typeof import('../src/lib/loadFile.ts')
beforeEach(async () => {
  // (Its module remembers until when the server wants no requests.)
  vi.resetModules()
  m = await import('../src/lib/loadFile.ts')
})

type Reply = number | [status: number, headers: Record<string, string>] | 'no answer' | 'broken'
/** A server that gives these answers in turn, the last one for ever, and a clock that only waiting moves. */
function server(...replies: Reply[]) {
  let now = 1_000_000
  const asked: { url: string; at: number; fresh: boolean }[] = []
  const waits: number[] = []
  const env: LoadEnv = {
    now: () => now,
    online: () => true,
    wait: (ms) => {
      waits.push(ms)
      now += ms
      return Promise.resolve()
    },
    fetch: (url, init) => {
      asked.push({ url, at: now, fresh: init?.cache === 'reload' })
      const r = replies[Math.min(asked.length, replies.length) - 1]
      if (r === 'no answer') return Promise.reject(new TypeError('Failed to fetch'))
      if (r === 'broken') return Promise.resolve(new Response('{"a":', { status: 200 }))
      const [status, headers] = typeof r === 'number' ? [r, {}] : r
      return Promise.resolve(new Response(status === 200 ? '{"a":1}' : 'no', { status, headers }))
    },
  }
  return { env, asked, waits }
}

describe('a file that does not come is asked for again', () => {
  it('429 twice, then it comes: the page gets it', async () => {
    const { env, asked, waits } = server(429, 429, 200)
    expect(await m.fetchJson('/x.json', {}, env)).toEqual({ a: 1 })
    expect(asked).toHaveLength(3)
    // Past the browser's own cache, which may hold the refusal.
    expect(asked.map((x) => x.fresh)).toEqual([false, true, true])
    const [first, second] = [asked[1].at - asked[0].at, asked[2].at - asked[1].at]
    expect(first).toBeGreaterThanOrEqual(1000)
    expect(second).toBeGreaterThanOrEqual(3000)
    expect(waits.length).toBeGreaterThan(0)
  })

  it('a dropped connection, also in the middle of the file, and a server error', async () => {
    expect(await m.fetchJson('/x.json', {}, server('no answer', 200).env)).toEqual({ a: 1 })
    expect(await m.fetchJson('/x.json', {}, server('broken', 503, 200).env)).toEqual({ a: 1 })
  })

  it('three times, longer each time, and then it fails', async () => {
    const { env, asked } = server(429)
    await expect(m.fetchJson('/x.json', {}, env)).rejects.toMatchObject({ status: 429 })
    expect(asked).toHaveLength(4)
    const gaps = asked.slice(1).map((x, i) => x.at - asked[i].at)
    expect(gaps[1]).toBeGreaterThan(gaps[0])
    expect(gaps[2]).toBeGreaterThan(gaps[1])
    expect(m.retrying.now()).toBe(false)
  })

  it('waits as long as the server says, in seconds or until a date', async () => {
    const a = server([429, { 'retry-after': '12' }], 200)
    await m.fetchJson('/x.json', {}, a.env)
    expect(a.asked[1].at - a.asked[0].at).toBeGreaterThanOrEqual(12_000)
    expect(m.retryAfter(new Date(50_000).toUTCString(), 30_000)).toBe(20_000)
    expect(m.retryAfter(null, 0)).toBe(0)
    expect(m.retryAfter('soon', 0)).toBe(0)
  })

  it('does not keep the learner waiting for minutes: the message comes at once, and asking again works', async () => {
    const { env, asked } = server([429, { 'retry-after': '300' }], 200)
    await expect(m.fetchJson('/x.json', {}, env)).rejects.toMatchObject({ status: 429 })
    expect(asked).toHaveLength(1)
    expect(await m.fetchJson('/x.json', {}, env)).toEqual({ a: 1 })
  })

  it('a 429 is about the visitor: every other file waits as well', async () => {
    const a = server([429, { 'retry-after': '10' }], 200)
    let waits = 0
    void m.fetchJson('/a.json', {}, { ...a.env, wait: () => new Promise(() => waits++) })
    await vi.waitFor(() => expect(waits).toBe(1))
    expect(m.retrying.now()).toBe(true)
    // The first one is still waiting when the second one is asked for, by the same clock.
    const b = server(200)
    await m.fetchJson('/b.json', {}, b.env)
    expect(b.asked[0].at - a.asked[0].at).toBeGreaterThanOrEqual(10_000)
  })

  it('a file that is not on the server any more is not asked for again: an update replaced it', async () => {
    const { env, asked } = server(404)
    const e: unknown = await m.fetchJson('/x.json', {}, env).catch((x: unknown) => x)
    expect(asked).toHaveLength(1)
    expect(m.needsNewPage(e)).toBe(true)
    expect(m.needsNewPage(new m.FileError('/x', 429))).toBe(false)
  })

  it('a connection that never answers: the saved copy is used soon, and a file that a page can do without is left out', async () => {
    const { env, waits } = server(200)
    const dead: LoadEnv = { ...env, fetch: () => new Promise(() => {}) }
    const saved = () => Promise.resolve({ old: 1 })
    expect(await m.fetchJson('/x.json', { saved }, dead)).toEqual({ old: 1 })
    expect(waits).toEqual([3000])
    expect(await m.fetchJson('/x.json', { saved }, { ...dead, online: () => false })).toEqual({ old: 1 })
    expect(waits[1]).toBeLessThan(1000)
    await expect(m.fetchJson('/x.json', { optional: true }, { ...dead, online: () => false })).rejects.toThrow()
    expect(waits[2]).toBeLessThanOrEqual(2000)
  })

  it('… but a new file that comes in time goes before the saved copy, and without a copy the page waits for the file', async () => {
    const { env } = server(200)
    const inTime: LoadEnv = { ...env, wait: () => new Promise(() => {}) }
    expect(await m.fetchJson('/x.json', { saved: () => Promise.resolve({ old: 1 }) }, inTime)).toEqual({ a: 1 })
    const slow: LoadEnv = { ...env, fetch: (u, i) => new Promise((ok) => setTimeout(ok, 20)).then(() => env.fetch(u, i)) }
    expect(await m.fetchJson('/x.json', { saved: () => Promise.resolve(undefined) }, slow)).toEqual({ a: 1 })
  })

  it('a saved copy is used at once, and a file that a page can do without does not wait for a connection', async () => {
    const a = server('no answer')
    expect(await m.fetchJson('/x.json', { saved: () => Promise.resolve({ old: 1 }) }, a.env)).toEqual({ old: 1 })
    expect(a.asked).toHaveLength(1)
    const b = server('no answer')
    await expect(m.fetchJson('/x.json', { optional: true }, { ...b.env, online: () => false })).rejects.toThrow()
    expect(b.asked).toHaveLength(1)
  })
})

describe('a script', () => {
  const failed = () => Promise.reject(new TypeError('Failed to fetch dynamically imported module: https://x.test/assets/Page-abc.js'))

  it('is asked for again after what the server says', async () => {
    const a = server([429, { 'retry-after': '7' }], 200)
    let n = 0
    const load = () => (++n < 2 ? failed() : Promise.resolve({ page: 1 }))
    expect(await m.importFile(load, {}, a.env)).toEqual({ page: 1 })
    expect(a.asked.map((x) => x.url)).toEqual(['https://x.test/assets/Page-abc.js'])
    expect(a.waits[0]).toBeGreaterThanOrEqual(7000)
  })

  it('that failed just now is not run once more before the server was asked why', async () => {
    const a = server(429, 200)
    let n = 0
    const why: unknown = await failed().catch((e: unknown) => e)
    expect(await m.importFile(() => Promise.resolve(++n), { failed: why }, a.env)).toBe(1)
    expect(a.waits).toHaveLength(1)
  })

  it('that comes but still counts as failed (Safari) needs a new page', async () => {
    const e: unknown = await m.importFile(failed, {}, server(200).env).catch((x: unknown) => x)
    expect(m.needsNewPage(e)).toBe(true)
    const unnamed = () => Promise.reject(new TypeError('Importing a module script failed.'))
    expect(m.needsNewPage(await m.importFile(unnamed, {}, server(200).env).catch((x: unknown) => x))).toBe(true)
  })
})
