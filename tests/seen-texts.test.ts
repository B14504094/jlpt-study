/** Mock exams take the reading texts and recordings a learner has never met, then those met longest ago (lib/seenTexts.ts). */
import { beforeEach, describe, expect, it } from 'vitest'
import type { Guide, Level, ListeningFile, MockTexts, MoreTexts, ReadingFile, TextSet } from '../src/data/schema.ts'
import { buildExport, parseExport } from '../src/lib/backup.ts'
import { buildMock, type MockContent, type MockSection } from '../src/lib/mock.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { cleanTexts, minuteNow, moreSet, seenTexts, textOf, unseenFirst, type TextMap } from '../src/lib/seenTexts.ts'
import { useAsked } from '../src/store/asked.ts'
import { EMPTY_PROGRESS } from '../src/store/progress.ts'
import { DEFAULT_SETTINGS } from '../src/store/settings.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { isKnownItem } from '../src/lib/questions.ts'
import { lessonData } from '../scripts/vite-lesson-data.ts'
import { fileURLToPath } from 'node:url'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dataFile, levelFiles } from './helpers.ts'

const guide = dataFile<Guide>('guide.json')
const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'] as const
const optional = <T>(kind: string, level: Level) => (existsSync(`src/data/${kind}/${level.toLowerCase()}.json`) ? dataFile<T>(`${kind}/${level.toLowerCase()}.json`) : undefined)
const contentOf = (level: Level): MockContent & { reading: ReadingFile } => ({
  ...levelFiles(level),
  level,
  checkpoint: null,
  reading: dataFile<ReadingFile>(`reading/${level.toLowerCase()}.json`),
  listening: dataFile<ListeningFile>(`listening/${level.toLowerCase()}.json`).items,
  exams: optional<MockTexts>('mock', level)?.sets,
  more: optional<MoreTexts>('more', level),
})
const idsOf = (s: TextSet) => [...s.passages, ...s.cloze, ...s.items].map((x) => x.id)
/** The levels with texts for exams only, and for how many exams. */
const EXAMS = LEVELS.map((level) => [level, contentOf(level).exams?.length ?? 0] as const).filter(([, n]) => n)
const textsOf = (sections: readonly MockSection[]) => [...new Set(sections.flatMap((s) => s.parts.flatMap((p) => p.questions.map(textOf))).filter((id) => id !== undefined))]

describe('what a learner has met', () => {
  beforeEach(() => useAsked.setState({ map: {}, texts: {} }))

  it('is kept with the time, and one text once', () => {
    useAsked.getState().see('n5-rd-001')
    useAsked.getState().see('n5-rd-001')
    useAsked.getState().see('n5-ls-002')
    expect(Object.keys(useAsked.getState().texts)).toEqual(['n5-rd-001', 'n5-ls-002'])
    expect(minuteNow() - useAsked.getState().texts['n5-rd-001']).toBeLessThan(2)
  })

  it('goes into the export file and back; older files, and older saves, have none', () => {
    const texts = { 'n5-rd-001': 29_000_000, 'n5-ls-003': 29_000_001 }
    const file = buildExport(EMPTY_PROGRESS, DEFAULT_SETTINGS, new Date(), undefined, {}, texts)
    expect(parseExport(JSON.stringify(file))!.texts).toEqual(texts)
    const old = parseExport(JSON.stringify(buildExport(EMPTY_PROGRESS, DEFAULT_SETTINGS)))!
    useAsked.getState().replace(old.asked, old.texts)
    expect(useAsked.getState().texts).toEqual({})
  })

  it('a broken save is left out', () => {
    expect(cleanTexts({ 'n5-rd-001': 3, 'n5-v-0001': 3, 'n5-ls-001': 'x', 'n4-cz-001': -1 })).toEqual({ 'n5-rd-001': 3 })
    for (const x of [undefined, null, [], 'x', 4]) expect(cleanTexts(x)).toEqual({})
  })

  it('a step finished before the app kept this counts as met, at the time it was finished', () => {
    const at = seenTexts({ 'n5-rd-002': 500 }, { 'n5-rd-001': { at: 60_000 * 400 }, 'n5-rd-002': { at: 60_000 * 300 }, 'n5-rd-004': { at: 0 } })
    expect(['n5-rd-001', 'n5-rd-002', 'n5-rd-003', 'n5-rd-004'].map(at)).toEqual([400, 500, 0, 1])
  })

  it('never met first, then longest ago', () => {
    const all = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }))
    const times: Record<string, number> = { a: 9, b: 0, c: 4, d: 0, e: 7 }
    for (let seed = 0; seed < 20; seed++) {
      const out = unseenFirst(all, (id) => times[id], mulberry32(seed)).map((x) => x.id)
      expect(out.slice(0, 2).sort()).toEqual(['b', 'd'])
      expect(out.slice(2)).toEqual(['c', 'e', 'a'])
    }
  })
})

describe('mock exams', () => {
  for (const level of ['N5', 'N4', 'N3', 'N2', 'N1'] as const) {
    const content = { ...contentOf(level), exams: undefined, more: undefined }
    const info = guide.levels.find((x) => x.level === level)!
    const mock = (seed: number, texts: TextMap) => textsOf(buildMock(content, info, mulberry32(seed), seenTexts(texts, {})))
    const all = [...content.reading.passages.map((p) => ({ id: p.id, kind: p.format as string })), ...content.reading.cloze.map((c) => ({ id: c.id, kind: 'cloze' })), ...content.listening.map((i) => ({ id: i.id, kind: `listen ${i.format}` }))]
    const kindOf = new Map(all.map((x) => [x.id, x.kind]))

    it(`${level}: what was met is only taken when nothing new of its kind is left, the oldest first`, () => {
      let texts: TextMap = {}
      for (let n = 1; n <= 6; n++) {
        const taken = mock(n, texts)
        for (const kind of new Set(all.map((x) => x.kind))) {
          const mine = taken.filter((id) => kindOf.get(id) === kind)
          const left = all.filter((x) => x.kind === kind && !taken.includes(x.id))
          const newest = Math.max(0, ...mine.map((id) => texts[id] ?? 0))
          for (const x of left) expect(texts[x.id] ?? 0, `mock ${n}, ${x.id} was left out`).toBeGreaterThanOrEqual(newest)
        }
        texts = { ...texts, ...Object.fromEntries(taken.map((id) => [id, n])) }
      }
    })
  }
})

describe('texts that only exams show', () => {
  const mock = (level: Level, seed: number, texts: TextMap) => textsOf(buildMock(contentOf(level), guide.levels.find((x) => x.level === level)!, mulberry32(seed), seenTexts(texts, {})))

  it('there are two exams of them at N5 and N4, one at N3, N2 and N1', () => {
    expect(Object.fromEntries(EXAMS)).toEqual({ N5: 2, N4: 2, N3: 1, N2: 1, N1: 1 })
  })

  for (const [level, exams] of EXAMS)
    it(`${level}: after all the practice, the first ${exams} mock exam(s) show nothing met before, one set each`, () => {
      const content = contentOf(level)
      for (let seed = 1; seed <= 10; seed++) {
        // Everything one can practise was done, long ago or today.
        let texts: TextMap = Object.fromEntries([...idsOf({ ...content.reading, items: [...content.listening] }), ...(content.more ? idsOf(content.more) : [])].map((id, i) => [id, 1 + (i % 50)]))
        for (let n = 0; n < exams; n++) {
          const taken = mock(level, seed * 10 + n, texts)
          expect(taken.filter((id) => texts[id])).toEqual([])
          expect([...taken].sort()).toEqual(idsOf(content.exams![n]).sort())
          texts = { ...texts, ...Object.fromEntries(taken.map((id) => [id, 100 + n])) }
        }
        // The next one takes what was met longest ago: here, none of the exam that has just been taken.
        const later = mock(level, seed, texts)
        expect(later.length).toBe(idsOf(content.exams![0]).length)
        expect(later.filter((id) => texts[id] === 100 + exams - 1)).toEqual([])
      }
    })

  it('are in no other file, not in the search, and no page or list knows them', () => {
    const examIds = EXAMS.flatMap(([level]) => contentOf(level).exams!.flatMap(idsOf))
    expect(new Set(examIds).size).toBe(examIds.length)
    for (const id of examIds) expect(id).toMatch(/^n[1-5]-x[rcl]-\d{3}$/)
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`) : [`${dir}/${e.name}`]))
    for (const f of files('src/data')) {
      if (!f.endsWith('.json') || f.startsWith('src/data/mock/')) continue
      expect(/n[1-5]-x[rcl]-\d/.test(readFileSync(f, 'utf8')), f).toBe(false)
    }
    const plugin = lessonData(fileURLToPath(new URL('..', import.meta.url)))
    for (const level of LEVELS) expect((plugin.load as (this: unknown, id: string) => string).call({ addWatchFile() {} }, `\0virtual:lesson-data/search/${level.toLowerCase()}`)).not.toMatch(/n[1-5]-x[rcl]-\d/)
    const none = { vocab: new Map(), grammar: new Map(), kanji: new Map() }
    for (const id of examIds) expect(isKnownItem(id, none)).toBe(false)
    // Only the mock exams load the file.
    const loads = files('src').filter((f) => /\.tsx?$/.test(f) && /exams: true/.test(readFileSync(f, 'utf8')))
    expect(loads).toEqual(['src/pages/Mock.tsx'])
  })
})

describe('extra practice', () => {
  const more = ['a', 'b', 'c', 'd'].map((id) => ({ id }))
  const path = ['p', 'q'].map((id) => ({ id }))
  const set = (times: Record<string, number>, last: string[] = [], seed = 1) => moreSet(more, path, 2, (id) => times[id] ?? 0, mulberry32(seed), last)

  it('never met first; a text of the path only once it was met there, and never the set just finished', () => {
    for (let seed = 0; seed < 20; seed++) {
      expect(set({ a: 5, b: 6 }, [], seed).sort()).toEqual(['c', 'd'])
      expect(set({ a: 5, b: 6, c: 7, d: 8 }, ['c', 'd'], seed)).toEqual(['a', 'b'])
      // `p` was read on the path before all of these; `q` never: it is still a step to do.
      expect(set({ a: 5, b: 6, c: 7, d: 8, p: 2 }, ['c', 'd'], seed)).toEqual(['p', 'a'])
      expect(set({ a: 5, b: 6, c: 7, d: 8 }, ['a', 'b', 'c', 'd'], seed)).toEqual(['a', 'b'])
    }
  })

  for (const level of ['N5', 'N4', 'N3'] as const)
    it(`${level}: as many of every kind as on the path, so the supply is twice what it was`, () => {
      const content = contentOf(level)
      const count = (s: TextSet) => {
        const out: Record<string, number> = { cloze: s.cloze.length }
        for (const x of [...s.passages, ...s.items]) out[x.format] = (out[x.format] ?? 0) + 1
        return out
      }
      expect(count(content.more!)).toEqual(count({ ...content.reading, items: [...content.listening] }))
    })
})

describe('recordings', () => {
  // The page does not shuffle their options: who always takes the same place must not do better than by chance.
  for (const level of ['N3', 'N2', 'N1'] as const)
    it(`${level}: in the exam and in the extra practice every place is right equally often`, () => {
      const { exams, more } = contentOf(level)
      for (const s of [...exams!, ...(more ? [more] : [])])
        for (const options of [3, 4]) {
          const mine = s.items.filter((i) => i.options.length === options)
          const counts = Array.from({ length: options }, (_, place) => mine.filter((i) => i.answer === place).length)
          expect(mine.length).toBeGreaterThan(options)
          expect(Math.max(...counts) - Math.min(...counts), `${options} options: ${counts.join(', ')}`).toBeLessThanOrEqual(1)
        }
    })

  it('no yes or no is a wrong reply to a question like 「暑くないですか」: either can be argued for', () => {
    // A yes may agree with 「暑い」 or with 「暑くない」, and so may a no.
    const asks = /(くない|じゃない|ではない|くありません|じゃありません|ではありません)(です)?か?[。？]$/
    const yesNo = /^(いいえ|いえ|いや|ううん|はい|ええ|うん)/
    const bad: string[] = []
    let asked = 0
    for (const level of LEVELS) {
      const { listening, exams, more } = contentOf(level)
      for (const i of [...listening, ...(exams ?? []).flatMap((s) => s.items), ...(more?.items ?? [])]) {
        if (i.format !== 'quick' || !asks.test(stripFurigana(i.script.at(-1)!.ja))) continue
        asked++
        i.options.forEach((o, n) => n !== i.answer && yesNo.test(stripFurigana(o)) && bad.push(`${i.id} ${stripFurigana(o)}`))
      }
    }
    expect(asked).toBeGreaterThan(1)
    expect(bad).toEqual([])
  })
})
