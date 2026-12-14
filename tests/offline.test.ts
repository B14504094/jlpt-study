import { describe, expect, it } from 'vitest'
import { laterLevel } from '../scripts/vite-offline.ts'
import { dataChunkName } from '../scripts/vite-lesson-data.ts'
import type { Level } from '../src/data/schema.ts'
import { dropOutdated, missingFiles, offlineState, saveLevels, type Env, type OfflineList } from '../src/lib/offline.ts'

// The first visit saves the app and N5; the other levels are saved when first opened, or all together from Settings.

const LIST: OfflineList = {
  N4: { bytes: 400, files: ['assets/n4/a.js', 'assets/n4/b.js'] },
  N1: { bytes: 1000, files: Array.from({ length: 10 }, (_, i) => `assets/n1/${i}.js`) },
}
const base = 'https://x.test/app/'

function env(have: string[] = [], bad: (url: string) => boolean = () => false) {
  const files = new Set(have.map((f) => base + f))
  const fetched: string[] = []
  const e: Env = {
    base,
    cache: {
      keys: () => Promise.resolve([...files].map((url) => ({ url }))),
      put: (url) => Promise.resolve(void files.add(url)),
      delete: (url) => Promise.resolve(files.delete(url)),
    },
    fetch: (url) => {
      fetched.push(url)
      return Promise.resolve(new Response('', { status: bad(url) ? 404 : 200 }))
    },
  }
  return { e, files, fetched }
}

describe('saving levels for offline use', () => {
  it('fetches only the files of the levels asked for, and only the missing ones', async () => {
    const { e, files, fetched } = env(['assets/n4/a.js'])
    const steps: string[] = []
    await saveLevels(LIST, ['N5', 'N4'], e, (d, n) => steps.push(`${d}/${n}`))
    expect(fetched).toEqual([`${base}assets/n4/b.js`])
    expect(files.size).toBe(2)
    expect(steps).toEqual(['0/1', '1/1'])
    await saveLevels(LIST, ['N4'], e)
    expect(fetched).toHaveLength(1)
  })

  it('fails when a file does not load, never saves an error page, and goes on from there next time', async () => {
    const broken = env([], (u) => u.endsWith('/3.js'))
    await expect(saveLevels(LIST, ['N1'], broken.e)).rejects.toThrow('404')
    expect(broken.files.has(`${base}assets/n1/3.js`)).toBe(false)
    const again = env([...broken.files].map((u) => u.slice(base.length)))
    await saveLevels(LIST, ['N1'], again.e)
    expect(again.files.size).toBe(10)
    expect(again.fetched).toHaveLength(10 - broken.files.size)
  })

  it('says which levels are complete and how much is left to download', async () => {
    expect(await offlineState(LIST, env().e)).toEqual({ saved: ['N5', 'N3', 'N2'], bytes: 1400 })
    expect(await offlineState(LIST, env(['assets/n4/a.js']).e)).toEqual({ saved: ['N5', 'N3', 'N2'], bytes: 1200 })
    const all = (['N4', 'N1'] as Level[]).flatMap((l) => LIST[l]!.files)
    expect(await offlineState(LIST, env(all).e)).toEqual({ saved: ['N5', 'N4', 'N3', 'N2', 'N1'], bytes: 0 })
  })

  it('after an update removes the files of the old version and keeps the rest', async () => {
    const { e, files } = env(['assets/n4/a.js', 'assets/n4/old.js'])
    expect(await dropOutdated(LIST, e)).toBe(1)
    expect([...files]).toEqual([`${base}assets/n4/a.js`])
    expect(await missingFiles(LIST, ['N4'], e)).toEqual([{ level: 'N4', url: `${base}assets/n4/b.js` }])
  })
})

describe('which files wait for their level to be opened', () => {
  it('N4 to N1, except what Home and the level pages of every level need', () => {
    expect(laterLevel('assets/n4/vocab-3-abc.js')).toBe('N4')
    expect(laterLevel('assets/n1/vocab-options-3-abc.js')).toBe('N1')
    expect(laterLevel('assets/n5/vocab-3-abc.js')).toBeUndefined()
    expect(laterLevel('assets/n2/outline-abc.js')).toBeUndefined()
    expect(laterLevel('assets/n2/path-abc.js')).toBeUndefined()
    expect(laterLevel('assets/index-abc.js')).toBeUndefined()
  })

  it('each data file is built into its level’s folder', () => {
    expect(dataChunkName('\0virtual:lesson-data/vocab/n4/3')).toBe('n4/vocab-3')
    expect(dataChunkName('\0virtual:lesson-data/kanji-options/n1/12')).toBe('n1/kanji-options-12')
    expect(dataChunkName('C:/x/src/data/reading/n3.json')).toBe('n3/reading')
    expect(dataChunkName('C:\\x\\src\\data\\path\\n3.json')).toBe('n3/path')
    expect(dataChunkName('C:/x/src/data/guide.json')).toBeUndefined()
    expect(dataChunkName(null)).toBeUndefined()
  })
})
