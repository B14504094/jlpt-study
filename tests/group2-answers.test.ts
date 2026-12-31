import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  LEVELS,
  type CheckpointData,
  type Drill,
  type ExtraFile,
  type GrammarFile,
  type KanjiFile,
  type ReadingFile,
  type VocabItem,
} from '../src/data/schema.ts'
import { MIN_WRONG, spellingsFor, type CheckedFile } from '../src/lib/checked.ts'
import { kanjiOwnReadingQuestion, kanjiTypedReadingQuestion } from '../src/lib/kanjiDrill.ts'
import { grammarOrderQuestion } from '../src/lib/questions.ts'
import { mulberry32 } from '../src/lib/rng.ts'

const readJson = <T,>(path: string) => JSON.parse(readFileSync(path, 'utf8')) as T

const vocabOf = (lv: string) => readJson<VocabItem[]>(`src/data/vocab/${lv}.json`)
const grammarOf = (lv: string) => readJson<GrammarFile>(`src/data/grammar/${lv}.json`)
const kanjiOf = (lv: string) => readJson<KanjiFile>(`src/data/kanji/${lv}.json`)
const checkedOf = (lv: string) => readJson<CheckedFile>(`src/data/checked/${lv}.json`)
const extraOf = (lv: string) => readJson<ExtraFile>(`src/data/extra/${lv}.json`)

describe('Group 2: right answers marked wrong & multi-answer questions', () => {
  it('n3-v-1998 (衆): excludes valid reading しゅ from wrong readings', () => {
    const kr = checkedOf('n3').vocab['n3-v-1998']?.kr ?? []
    expect(kr).not.toContain('しゅ')
    expect(kr.length).toBeGreaterThanOrEqual(MIN_WRONG)
  })

  it('n1-v-1077 (蔵): excludes valid spelling 倉 from wrong spellings and lists it in spellings', () => {
    const item = vocabOf('n1').find((v) => v.id === 'n1-v-1077')!
    const kw = checkedOf('n1').vocab['n1-v-1077']?.kw ?? []
    expect(kw).not.toContain('倉')
    expect(kw.length).toBeGreaterThanOrEqual(MIN_WRONG)
    expect(item.spellings).toContain('倉')
  })

  it('n3-k-367 (幾): uses valid kun reading いく without wrong distractors and accepts き/いく/いくつ/いくら when typed', () => {
    const k = kanjiOf('n3').kanji.find((x) => x.id === 'n3-k-367')!
    const own = checkedOf('n3').kanji['n3-k-367']?.own!
    expect(own.a).toBe('いく')
    expect(own.w.length).toBeGreaterThanOrEqual(MIN_WRONG)
    for (const bad of own.w) {
      expect(['いく', 'き', 'いくつ', 'いくら']).not.toContain(bad)
    }

    const ko = kanjiOwnReadingQuestion({ ...k, checked: { m: [], own } }, mulberry32(1))!
    expect(ko.options[ko.answer]).toEqual({ t: 'ja', furi: 'いく' })

    const kt = kanjiTypedReadingQuestion(k)!
    const accepted = [kt.reading, ...(kt.accept ?? [])]
    for (const r of ['き', 'いく', 'いくつ', 'いくら']) {
      expect(accepted).toContain(r)
    }
  })

  it('n1-g-021 (★ order): eliminates ambiguous ようやくにして and fixes ★ on slot 1 (にして) across all seeds', () => {
    const point = grammarOf('n1').points.find((p) => p.id === 'n1-g-021')!
    const checkedOrder = checkedOf('n1').grammar['n1-g-021']?.order?.[0]!
    expect(point.order[0].pieces).toEqual(['{十年目|じゅうねんめ}', 'にして', 'ついに', '{第一子|だいいっし}が'])
    expect(checkedOrder.star).toEqual([1])
    expect(checkedOrder.also).toEqual([[0, 1, 3, 2]])

    const pointWithChecked = { ...point, checked: { pattern: [], order: [checkedOrder], spot: {}, typed: {}, rewrite: {} } }
    for (let seed = 1; seed <= 50; seed++) {
      const q = grammarOrderQuestion(pointWithChecked, point.order[0], mulberry32(seed))!
      expect(q.starSlot).toBe(1)
      expect(q.pieces[q.answer]).toBe('にして')
    }
  })

  it('removes ambiguous second-right-answer distractors in Group 2 extra sentences (plus sister items)', () => {
    const n1Sentences = new Map(extraOf('n1').sentences.map((s) => [s.id, s]))
    const n2Sentences = new Map(extraOf('n2').sentences.map((s) => [s.id, s]))

    const s0002 = n1Sentences.get('n1-s-0002')!
    expect(s0002.wrong).not.toContain('{載|の}るそばから')
    expect(s0002.wrong.length).toBeGreaterThanOrEqual(MIN_WRONG)
    expect(s0002.zhHant).toBe('那篇報導一登上網路，電話就一通接一通打來。')

    const s0001 = n1Sentences.get('n1-s-0001')!
    expect(s0001.wrong).not.toContain('{鳴|な}るそばから')
    expect(s0001.wrong.length).toBeGreaterThanOrEqual(MIN_WRONG)

    const s0014 = n1Sentences.get('n1-s-0014')!
    expect(s0014.wrong).not.toContain('{傘|かさ}を{捨|す}てたそばから')
    expect(s0014.wrong.length).toBeGreaterThanOrEqual(MIN_WRONG)

    const s0013 = n1Sentences.get('n1-s-0013')!
    expect(s0013.wrong).not.toContain('{慣|な}れてきたそばから')
    expect(s0013.wrong.length).toBeGreaterThanOrEqual(MIN_WRONG)

    const s0269 = n1Sentences.get('n1-s-0269')!
    expect(s0269.wrong).not.toContain('べし')
    expect(s0269.wrong.length).toBeGreaterThanOrEqual(MIN_WRONG)

    const s0334 = n1Sentences.get('n1-s-0334')!
    expect(s0334.wrong).not.toContain('べくもない')
    expect(s0334.wrong.length).toBeGreaterThanOrEqual(MIN_WRONG)

    const s0028 = n2Sentences.get('n2-s-0028')!
    expect(s0028.wrong).not.toContain('に{先立|さきだ}って')
    expect(s0028.wrong).not.toContain('にかかわらず')
    expect(s0028.wrong.length).toBeGreaterThanOrEqual(MIN_WRONG)
  })

  it('removes valid alternate readings found by cross-level scan from checked.kr', () => {
    const cases: [string, string, string[]][] = [
      ['n2', 'n2-v-1257', ['にょうぼ']],
      ['n2', 'n2-v-0980', ['する']],
      ['n1', 'n1-v-0433', ['すべらか']],
      ['n1', 'n1-v-2697', ['いりくち', 'はいりぐち']],
    ]
    for (const [lv, id, forbidden] of cases) {
      const kr = checkedOf(lv).vocab[id]?.kr ?? []
      for (const r of forbidden) expect(kr, `${id} kr`).not.toContain(r)
      expect(kr.length, `${id} kr count`).toBeGreaterThanOrEqual(MIN_WRONG)
    }
  })

  it('across all levels (N5–N1), no checked kr contains item readings/homographs and no kw/kz contains alt/spellings', () => {
    for (const level of LEVELS) {
      const lv = level.toLowerCase()
      const vocab = vocabOf(lv)
      const checked = checkedOf(lv).vocab
      for (const v of vocab) {
        const c = checked[v.id]
        if (!c) continue
        if (c.kr) {
          const invalidWrongReadings = new Set([...(v.readings ?? []), ...(v.homographs ?? [])])
          for (const r of c.kr) {
            expect(invalidWrongReadings.has(r), `${v.id} (${v.word}) kr has ${r}`).toBe(false)
          }
        }
        const validSpellings = new Set([...(v.alt ?? []), ...(v.spellings ?? [])])
        for (const w of c.kw ?? []) {
          expect(validSpellings.has(w), `${v.id} (${v.word}) kw has ${w}`).toBe(false)
        }
        for (const w of spellingsFor(c)) {
          expect(validSpellings.has(w), `${v.id} (${v.word}) kz has ${w}`).toBe(false)
        }
      }
    }
  })

  it('keeps the 6 AUDIT.md Group 2 items that were already clean on main unchanged and valid', () => {
    const drillsN2 = readJson<Drill[]>('src/data/drills/n2.json')
    const d0187 = drillsN2.find((d) => d.id === 'n2-d-0187')!
    expect(d0187.right).toContain('工場')

    const grammarN2 = grammarOf('n2').points
    const g098 = grammarN2.find((p) => p.id === 'n2-g-098')!
    expect(g098.fill[0].options[g098.fill[0].answer]).toBe('せ')
    const g111 = grammarN2.find((p) => p.id === 'n2-g-111')!
    expect(g111.fill[0].options[g111.fill[0].answer]).toBe('{解|と}け')

    const cpN2 = readJson<CheckpointData>('src/data/checkpoint/n2.json')
    const u014 = cpN2.usage!.find((u) => u.id === 'n2-u-014')!
    expect(u014.options[u014.answer]).toContain('意見')

    const rdN3 = readJson<ReadingFile>('src/data/reading/n3.json')
    const rd012 = rdN3.passages.find((p) => p.id === 'n3-rd-012')!
    expect(rd012.questions.map((q) => q.answer)).toEqual([2, 3, 0, 2])

    const cpN1 = readJson<CheckpointData>('src/data/checkpoint/n1.json')
    const p006 = cpN1.paraphrase.find((p) => p.id === 'n1-p-006')!
    expect(p006.options[p006.answer]).toContain('どうすることもできず')
  })
})
