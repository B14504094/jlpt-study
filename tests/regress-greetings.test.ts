// Regression tests for M-101: the everyday greetings are N5 vocabulary, and old n3/n2 ids still work.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const dataDir = fileURLToPath(new URL('../src/data/', import.meta.url))
const vocab = (lv: string) => JSON.parse(readFileSync(join(dataDir, 'vocab', `${lv}.json`), 'utf8')) as { id: string; level: string; lesson: number; reading: string; word: string }[]

const GREETINGS = [
  'おはよう', 'こんにちは', 'こんばんは', 'さようなら', 'ありがとう', 'すみません', 'ごめんなさい', 'はじめまして',
  'よろしく', 'どうぞよろしく', 'いただきます', 'ごちそうさま', 'いってきます', 'いってらっしゃい', 'ただいま', 'おかえり', 'どういたしまして',
]
const OLD_IDS = [
  'n2-v-0284', 'n3-v-0947', 'n2-v-0629', 'n2-v-0670', 'n3-v-0346', 'n3-v-0246', 'n3-v-0936', 'n2-v-1302', 'n3-v-1146',
  'n3-v-1567', 'n3-v-0382', 'n2-v-0602', 'n2-v-0180', 'n2-v-0179', 'n2-v-1017', 'n2-v-1168', 'n2-v-0254',
]

describe('greetings are N5 vocabulary (M-101)', () => {
  it('the N5 vocabulary has every greeting, in one lesson', () => {
    const n5 = vocab('n5')
    const found = GREETINGS.map((r) => n5.find((v) => v.reading === r))
    expect(found.every(Boolean), `missing: ${GREETINGS.filter((_, i) => !found[i])}`).toBe(true)
    expect(found.every((v) => v!.level === 'N5' && v!.id.startsWith('n5-v-'))).toBe(true)
    expect(new Set(found.map((v) => v!.lesson)).size).toBe(1)
  })

  it('the N3 and N2 vocabulary no longer have them', () => {
    for (const lv of ['n3', 'n2']) {
      const have = vocab(lv).filter((v) => GREETINGS.includes(v.reading) && v.reading === v.word.replace('お帰り', 'おかえり'))
      expect(have.map((v) => v.id)).toEqual([])
      expect(vocab(lv).filter((v) => OLD_IDS.includes(v.id))).toEqual([])
    }
  })

  it('the N5 path reaches the greetings lesson early', () => {
    const lesson = vocab('n5').find((v) => v.reading === 'おはよう')!.lesson
    const path = JSON.parse(readFileSync(join(dataDir, 'path', 'n5.json'), 'utf8')) as { stages: { steps: { kind: string; lesson?: number }[] }[] }
    const steps = path.stages.flatMap((s) => s.steps)
    const at = steps.findIndex((s) => s.kind === 'vocab' && s.lesson === lesson)
    expect(at).toBeGreaterThanOrEqual(0)
    expect(at).toBeLessThan(10)
  })
})

describe('old ids are carried over', () => {
  const store = new Map<string, string>()
  const fakeStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size
    },
  }
  beforeEach(() => {
    store.clear()
    vi.resetModules()
    vi.stubGlobal('localStorage', fakeStorage)
    vi.stubGlobal('window', Object.assign(new EventTarget(), { localStorage: fakeStorage }))
  })

  const card = (reps: number, due = 100) => ({ ef: 2.5, iv: 6, reps, due, lapses: 0 })

  it('loading saved progress with old ids yields the new ids, nothing lost', async () => {
    store.set(
      'jlpt.progress.v1',
      JSON.stringify({
        version: 1,
        state: {
          cards: { 'n2-v-0284': card(3), 'n3-v-0346': card(1), 'n3-v-0001': card(2), 'n5-v-0717': card(5) },
          mistakes: { 'n3-v-0246': { n: 2, at: 10 }, 'n2-v-1017': { n: 1, at: 5 } },
          done: { kana: { at: 1 } },
        },
      }),
    )
    const { useProgress } = await import('../src/store/progress.ts')
    const s = useProgress.getState()
    expect(Object.keys(s.cards).sort()).toEqual(['n3-v-0001', 'n5-v-0713', 'n5-v-0717'])
    expect(s.cards['n5-v-0713']).toEqual(card(3))
    // both the old and the new id existed: the better record (more repetitions) wins
    expect(s.cards['n5-v-0717']).toEqual(card(5))
    expect(Object.keys(s.mistakes).sort()).toEqual(['n5-v-0718', 'n5-v-0727'])
    expect(s.mistakes['n5-v-0718']).toEqual({ n: 2, at: 10 })
    expect(s.done.kana).toBeDefined()
  })

  it('importing a backup with old ids yields the new ids, and is idempotent', async () => {
    const { parseExport } = await import('../src/lib/backup.ts')
    const { migrateMovedIds } = await import('../src/data/movedIds.ts')
    const file = {
      app: 'jlpt-study',
      version: 1,
      exportedAt: '2026-01-01T00:00:00.000Z',
      progress: {
        cards: { 'n2-v-0284': card(2), 'n5-v-0713': card(4), 'n3-v-0947': card(1) },
        mistakes: { 'n2-v-0284': { n: 1, at: 3 }, 'n5-v-0713': { n: 2, at: 9 } },
        days: {},
        checkpoints: {},
        unlocked: ['N5'],
      },
    }
    const parsed = parseExport(JSON.stringify(file))!
    expect(Object.keys(parsed.progress.cards).sort()).toEqual(['n5-v-0713', 'n5-v-0714'])
    expect(parsed.progress.cards['n5-v-0713']).toEqual(card(4))
    expect(parsed.progress.mistakes['n5-v-0713']).toEqual({ n: 3, at: 9 })
    expect(migrateMovedIds(parsed.progress)).toEqual(parsed.progress)
  })
})

describe('no stale ids in src/data', () => {
  it('no data file still names an old greeting id', () => {
    const hits: string[] = []
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f)
        if (statSync(p).isDirectory()) walk(p)
        else if (f !== 'movedIds.ts') {
          const text = readFileSync(p, 'utf8')
          for (const id of OLD_IDS) if (text.includes(`"${id}"`)) hits.push(`${f}: ${id}`)
        }
      }
    }
    walk(dataDir)
    expect(hits).toEqual([])
  })
})
