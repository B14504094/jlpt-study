import { beforeEach, describe, expect, it, vi } from 'vitest'
import { laterLevel } from '../scripts/vite-offline.ts'
import { dataChunkName } from '../scripts/vite-lesson-data.ts'
import type { Level } from '../src/data/schema.ts'
import { dataFile } from '../src/lib/dataFiles.ts'
import type { Env, OfflineList } from '../src/lib/offline.ts'

// The first visit saves the app and N5; the other levels are saved when first opened, or all together from Settings.

const LIST: OfflineList = {
  N4: { bytes: 400, files: ['assets/n4/a.js', 'assets/n4/b.js'] },
  N1: { bytes: 1000, files: Array.from({ length: 10 }, (_, i) => `assets/n1/${i}.js`) },
}
const base = 'https://x.test/app/'

type Reply = number | [status: number, headers: Record<string, string>] | 'no answer'
/** A cache with these files, and a server that gives `reply` (200 when it says nothing); the clock goes on to the next wait that ends once no file is on its way. */
function env(have: string[] = [], reply: (url: string, n: number) => Reply | undefined = () => undefined) {
  const files = new Set(have.map((f) => base + f))
  const fetched: string[] = []
  const at: number[] = []
  let now = 1_000_000
  let open = 0
  let most = 0
  let timers: { at: number; ok: () => void }[] = []
  const tick = () => {
    if (!timers.length) return
    if (!open) {
      now = Math.max(now, Math.min(...timers.map((t) => t.at)))
      const over = timers.filter((t) => t.at <= now)
      timers = timers.filter((t) => t.at > now)
      for (const t of over) t.ok()
    }
    setTimeout(tick, 3)
  }
  const e: Env = {
    base,
    now: () => now,
    wait: (ms) =>
      new Promise((ok) => {
        timers.push({ at: now + ms, ok })
        if (timers.length === 1) setTimeout(tick, 3)
      }),
    cache: {
      keys: () => Promise.resolve([...files].map((url) => ({ url }))),
      put: (url) => Promise.resolve(void files.add(url)),
      delete: (url) => Promise.resolve(files.delete(url)),
    },
    fetch: async (url) => {
      const n = fetched.push(url)
      at.push(now)
      most = Math.max(most, ++open)
      await new Promise((ok) => setTimeout(ok, 1))
      open--
      const r = reply(url, n) ?? 200
      if (r === 'no answer') throw new TypeError('Failed to fetch')
      const [status, headers] = typeof r === 'number' ? [r, {}] : r
      return new Response('', { status, headers })
    },
  }
  return { e, files, fetched, at, atOnce: () => most }
}

let m: typeof import('../src/lib/offline.ts')
beforeEach(async () => {
  // (Its module remembers until when the server wants no requests.)
  vi.resetModules()
  m = await import('../src/lib/offline.ts')
})

describe('saving levels for offline use', () => {
  it('fetches only the files of the levels asked for, and only the missing ones', async () => {
    const { e, files, fetched } = env(['assets/n4/a.js'])
    const steps: string[] = []
    await m.saveLevels(LIST, ['N5', 'N4'], e, { onProgress: (d, n) => steps.push(`${d}/${n}`) })
    expect(fetched).toEqual([`${base}assets/n4/b.js`])
    expect(files.size).toBe(2)
    expect(steps).toEqual(['0/1', '1/1'])
    await m.saveLevels(LIST, ['N4'], e)
    expect(fetched).toHaveLength(1)
  })

  it('fails when a file is not there, never saves an error page, and goes on from there next time', async () => {
    const broken = env([], (u) => (u.endsWith('/3.js') ? 404 : undefined))
    await expect(m.saveLevels(LIST, ['N1'], broken.e)).rejects.toThrow('404')
    expect(broken.files.has(`${base}assets/n1/3.js`)).toBe(false)
    // (What was on its way when it failed still arrives.)
    await new Promise((ok) => setTimeout(ok, 20))
    const again = env([...broken.files].map((u) => u.slice(base.length)))
    await m.saveLevels(LIST, ['N1'], again.e)
    expect(again.files.size).toBe(10)
    expect(again.fetched).toHaveLength(10 - broken.files.size)
  })

  it('after a 429 it waits as long as the server says, slows down to one file at a time, and goes on to the end', async () => {
    const x = env([], (_u, n) => (n === 3 ? [429, { 'retry-after': '40' }] : undefined))
    await m.saveLevels(LIST, ['N1'], x.e, { pace: { parallel: 2, gap: 0 } })
    expect(x.files.size).toBe(10)
    const refused = x.at[2]
    const later = x.at.slice(4)
    // (One more may have been on its way.)
    expect(later.every((t) => t >= refused + 40_000)).toBe(true)
    expect(later.slice(1).every((t, i) => t - later[i] >= 2000)).toBe(true)
  })

  it.each([1, 2, 3, 4])('… whichever of the files on their way is refused (request %i)', async (which) => {
    // (The one that waited and the one that was refused both went on when the wait was over.)
    const x = env([], (_u, n) => (n === which ? [429, { 'retry-after': '3' }] : undefined))
    await m.saveLevels(LIST, ['N1'], x.e, { pace: m.FAST })
    expect(x.files.size).toBe(10)
    const later = x.at.filter((t) => t > x.at[which - 1])
    expect(later.length).toBeGreaterThan(2)
    expect(later[0] - x.at[which - 1]).toBeGreaterThanOrEqual(3000)
    expect(later.slice(1).map((t, i) => t - later[i]).filter((gap) => gap < 2000)).toEqual([])
  })

  it('a dropped connection is waited for; a server that goes on refusing ends it, and the rest stays for later', async () => {
    const dropped = env([], (_u, n) => (n < 4 ? 'no answer' : undefined))
    await m.saveLevels(LIST, ['N4'], dropped.e, { pace: m.SLOW })
    expect(dropped.files.size).toBe(2)
    const refusing = env(['assets/n1/0.js'], () => 429)
    await expect(m.saveLevels(LIST, ['N1'], refusing.e, { pace: m.SLOW })).rejects.toThrow('429')
    expect(refusing.fetched.length).toBeLessThanOrEqual(6)
    expect(refusing.files.size).toBe(1)
  })

  it('is slow when nobody waits for it, and stops for something more urgent', async () => {
    const x = env()
    await m.saveLevels(LIST, ['N1'], x.e, { pace: m.SLOW, stop: () => x.fetched.length >= 4 })
    expect(x.fetched).toHaveLength(4)
    expect(x.atOnce()).toBe(1)
    expect(x.at.slice(1).every((t, i) => t - x.at[i] >= 1000)).toBe(true)
    const y = env()
    await m.saveLevels(LIST, ['N1'], y.e, { pace: m.QUIET })
    expect(y.atOnce()).toBe(2)
  })

  it('says which levels are complete and how much is left to download', async () => {
    expect(await m.offlineState(LIST, env().e)).toEqual({ saved: ['N5', 'N3', 'N2'], bytes: 1400 })
    expect(await m.offlineState(LIST, env(['assets/n4/a.js']).e)).toEqual({ saved: ['N5', 'N3', 'N2'], bytes: 1200 })
    const all = (['N4', 'N1'] as Level[]).flatMap((l) => LIST[l]!.files)
    expect(await m.offlineState(LIST, env(all).e)).toEqual({ saved: ['N5', 'N4', 'N3', 'N2', 'N1'], bytes: 0 })
  })

  it('nothing is saved before the app itself is: a level alone does not open', async () => {
    const { e } = env([...LIST.N4!.files, ...LIST.N1!.files])
    expect((await m.offlineState(LIST, e, false)).saved).toEqual([])
    expect((await m.offlineState(LIST, e, true)).saved).toEqual(expect.arrayContaining(['N5', 'N4', 'N1']))
  })
})

describe('a level saved by an older version of the site', () => {
  const list: OfflineList = {
    N1: { bytes: 900, files: ['assets/n1/vocab-1-3-0abc1234.json', 'assets/n1/vocab-4-6-0abc1234.json', 'assets/n1/vocab-options-1-6-0abc1234.json', 'assets/n1/search-NEWnew12.js'] },
    N2: { bytes: 100, files: ['assets/n2/vocab-1-2-0abc1234.json'] },
  }
  // One script a lesson, as every version before the packs had it.
  const old = [...[1, 2, 3, 4, 5, 6].flatMap((n) => [`assets/n1/vocab-${n}-Bx7dQ_aZ.js`, `assets/n1/vocab-options-${n}-C-7dQ_aZ.js`]), 'assets/n1/search-OLDold12.js']

  it('still counts as saved, until its new files are', async () => {
    const x = env(old)
    expect(await m.hasCopy(list, 'N1', x.e)).toBe(true)
    expect((await m.offlineState(list, x.e)).saved).toContain('N1')
    // One lesson missing: not a whole copy.
    expect(await m.hasCopy(list, 'N1', env(old.filter((f) => !f.includes('vocab-5'))).e)).toBe(false)
    // An older version with packs of other sizes is one as well.
    expect(await m.hasCopy({ N1: { bytes: 1, files: [list.N1!.files[1]] } }, 'N1', env(['assets/n1/vocab-1-5-1zzzzzzz.json', 'assets/n1/vocab-6-9-1zzzzzzz.json']).e)).toBe(true)
  })

  it('loses its old files only when every new one of the level is saved', async () => {
    const x = env([...old, 'assets/n2/vocab-1-Bx7dQ_aZ.js'])
    await m.saveLevels(list, ['N1'], x.e, { pace: m.SLOW, stop: () => x.fetched.length >= 3 })
    expect(await m.dropOutdated(list, 'N1', x.e)).toBe(0)
    for (const f of old) expect(x.files.has(base + f)).toBe(true)
    await m.saveLevels(list, ['N1'], x.e)
    expect(await m.dropOutdated(list, 'N1', x.e)).toBe(old.length)
    // (N2 is not saved yet: its old files stay.)
    expect([...x.files].sort()).toEqual([...list.N1!.files, 'assets/n2/vocab-1-Bx7dQ_aZ.js'].map((f) => base + f).sort())
  })
})

describe('which files wait for their level to be opened', () => {
  it('N4 to N1, except what Home and the level pages of every level need', () => {
    expect(laterLevel('assets/n4/vocab-3-abc.js')).toBe('N4')
    expect(laterLevel('assets/n1/vocab-options-1-23-0abc1234.json')).toBe('N1')
    expect(laterLevel('assets/n5/vocab-1-13-0abc1234.json')).toBeUndefined()
    expect(laterLevel('assets/n5/vocab-3-abc.js')).toBeUndefined()
    expect(laterLevel('assets/n2/outline-abc.js')).toBeUndefined()
    expect(laterLevel('assets/n2/path-abc.js')).toBeUndefined()
    // The verbs for the drill are in the files of the lessons too.
    expect(laterLevel('assets/n2/conj-abc.js')).toBeUndefined()
    expect(laterLevel('assets/index-abc.js')).toBeUndefined()
  })

  it('each data file is built into its level’s folder', () => {
    expect(dataChunkName('\0virtual:lesson-data/search/n4')).toBe('n4/search')
    expect(dataChunkName('C:/x/src/data/reading/n3.json')).toBe('n3/reading')
    expect(dataChunkName('C:\\x\\src\\data\\path\\n3.json')).toBe('n3/path')
    expect(dataChunkName('C:/x/src/data/guide.json')).toBeUndefined()
    expect(dataChunkName(null)).toBeUndefined()
  })

  it('its name says what is in it', () => {
    expect(dataFile('https://x.test/app/assets/n1/vocab-options-1-23-0abc1234.json')).toEqual({ code: 'n1', name: 'vocab-options', lessons: [1, 23] })
    expect(dataFile('https://x.test/app/assets/n1/vocab-3-Bx7dQ_aZ.js')).toEqual({ code: 'n1', name: 'vocab', lessons: [3, 3] })
    expect(dataFile('https://x.test/app/assets/n1/grammar-options-11-22-Q3uxy.js')).toEqual({ code: 'n1', name: 'grammar-options', lessons: [11, 11] })
    expect(dataFile('https://x.test/app/assets/n1/drill-steps-C4ehNAJP.js')).toEqual({ code: 'n1', name: 'drill-steps' })
    expect(dataFile('https://x.test/app/assets/index-C4ehNAJP.js')).toBeUndefined()
  })
})
