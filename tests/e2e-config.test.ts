import { readFileSync, readdirSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'

// BUGS.md T-11: the live suite ran with the default workers (half the CPUs) and no
// retry, so about a dozen tests timed out against GitHub Pages on every run and had
// to be rerun by hand. Live runs now use 2 workers and retry a failed test once;
// local runs keep the defaults.
async function loadConfig(live: string | undefined) {
  vi.resetModules()
  if (live === undefined) delete process.env.E2E_BASE_URL
  else process.env.E2E_BASE_URL = live
  return (await import('../playwright.config.ts')).default
}

describe('playwright config', () => {
  const saved = process.env.E2E_BASE_URL
  afterEach(() => {
    if (saved === undefined) delete process.env.E2E_BASE_URL
    else process.env.E2E_BASE_URL = saved
  })

  it('live runs use 2 workers and retry once', async () => {
    const config = await loadConfig('https://b14504094.github.io/jlpt-study/')
    expect(config.workers).toBe(2)
    expect(config.retries).toBe(1)
    expect(config.webServer).toBeUndefined()
  })

  it('local runs keep the default workers and no retry', async () => {
    const config = await loadConfig(undefined)
    expect(config.workers).toBeUndefined()
    expect(config.retries ?? 0).toBe(0)
  })

  // The deploy checks the live suite out without audio/ (300 MB). A test file that read it while it was loaded stopped the
  // whole suite before its first test (2026-12-28).
  it('no browser test reads the recordings while its file is loaded', () => {
    const early = /^(const|let|export const) (?!.*=>).*audio\//
    const lines = readdirSync('e2e')
      .filter((f) => f.endsWith('.ts'))
      .flatMap((f) => readFileSync(`e2e/${f}`, 'utf8').split(/\r?\n/).map((l) => ({ f, l })))
    expect(lines.filter(({ l }) => early.test(l))).toEqual([])
    expect("const dir = 'audio/0'").toMatch(early)
  })
})
