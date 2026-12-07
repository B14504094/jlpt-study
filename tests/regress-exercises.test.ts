/**
 * Regression tests for the exercise findings C-019 … C-024 of REVIEW.md: a learner must never be
 * marked wrong for a correct answer (a second accepted reading, another spelling of the same word,
 * a near-synonymous grammar pattern, a kanji with the same meaning).
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { GrammarPoint, Kanji, VocabItem } from '../src/data/schema.ts'
import {
  contextQuestion,
  homophoneKanji,
  kanjiCandidates,
  kanjiCounts,
  kanjiReadingQuestion,
  kanjiWritingQuestion,
} from '../src/lib/checkpoint.ts'
import { checkReading } from '../src/lib/kana.ts'
import { kanjiMeaningQuestion } from '../src/lib/kanjiDrill.ts'
import { grammarPatternQuestion, vocabTypeQuestion } from '../src/lib/questions.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import type { McQuestion } from '../src/lib/types.ts'
import { txt } from './helpers.ts'

// Several tests build every question of every level: give them time on a slow CI machine.
vi.setConfig({ testTimeout: 60_000 })

const LEVELS = ['n5', 'n4', 'n3', 'n2', 'n1'] as const
const read = (path: string): unknown => JSON.parse(readFileSync(fileURLToPath(new URL(`../src/data/${path}`, import.meta.url)), 'utf8'))

const vocabBy = Object.fromEntries(LEVELS.map((l) => [l, read(`vocab/${l}.json`) as VocabItem[]]))
const grammarBy = Object.fromEntries(LEVELS.map((l) => [l, (read(`grammar/${l}.json`) as { points: GrammarPoint[] }).points]))
const kanjiBy = Object.fromEntries(LEVELS.map((l) => [l, (read(`kanji/${l}.json`) as { kanji: Kanji[] }).kanji]))
const allVocab = LEVELS.flatMap((l) => vocabBy[l])
const levelOf = (id: string) => id.slice(0, 2) as (typeof LEVELS)[number]
const item = (id: string): VocabItem => {
  const v = allVocab.find((x) => x.id === id)
  if (!v) throw new Error(`no vocabulary item ${id}`)
  return v
}
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1)
const optionTexts = (q: McQuestion) => q.options.map(txt)

describe('C-019 the listed reading is never a wrong option, items read differently in the sentence are skipped', () => {
  const rendaku = ['n3-v-1415', 'n3-v-1238', 'n2-v-0098', 'n2-v-0065', 'n1-v-0085', 'n1-v-0170', 'n1-v-0149']

  it('玉 n3-v-1415 never offers たま as a wrong option', () => {
    const v = item('n3-v-1415')
    for (const seed of SEEDS) {
      const q = kanjiReadingQuestion(v, vocabBy.n3, mulberry32(seed))
      if (q) expect(optionTexts(q).filter((_, i) => i !== q.answer)).not.toContain('たま')
    }
  })

  it('skips the seven rendaku words for the reading question and the context question', () => {
    for (const id of rendaku) {
      const v = item(id)
      const pool = vocabBy[levelOf(id)]
      for (const seed of SEEDS.slice(0, 10)) {
        expect(kanjiReadingQuestion(v, pool, mulberry32(seed)), `${id} kanjiReading`).toBeUndefined()
        expect(contextQuestion(v, pool, mulberry32(seed)), `${id} context`).toBeUndefined()
      }
    }
  })

  it('never lists the listed reading as a wrong option and keys the listed reading, for every kanji question', () => {
    for (const l of LEVELS) {
      const vocab = vocabBy[l]
      for (const v of kanjiCandidates(vocab)) {
        if (v.example.target !== v.word.replace(/〜/g, '')) continue
        const q = kanjiReadingQuestion(v, vocab, mulberry32(7))
        if (!q) continue
        const key = txt(q.options[q.answer])
        const listed = [v.reading.replace(/〜/g, ''), ...(v as VocabItem & { readings?: string[] }).readings ?? []]
        expect(listed, `${v.id} ${v.word} key ${key}`).toContain(key)
        for (const [i, o] of optionTexts(q).entries()) {
          if (i !== q.answer) expect(listed, `${v.id} ${v.word} wrong option ${o}`).not.toContain(o)
        }
      }
    }
  })

  it('does not match the target inside another word (段 inside 階段, 弓 inside 弓道部)', () => {
    const dan = item('n3-v-1429')
    for (const seed of SEEDS.slice(0, 10)) {
      const q = kanjiReadingQuestion(dan, vocabBy.n3, mulberry32(seed))
      // either skipped or the highlighted word is a whole ruby group
      if (q) expect(txt(q.options[q.answer])).not.toBe('いちだん')
    }
  })
})

describe('C-020 no wrong option is another accepted reading of the word', () => {
  const cases: [string, string][] = [
    ['n5-v-0342', 'せ'], // 背 せい / せ
    ['n5-v-0608', 'ほんと'], // 本当 ほんとう / ほんと
    ['n3-v-1941', 'ほんとう'],
    ['n3-v-0362', 'ゆき'], // 行き いき / ゆき
    ['n3-v-0363', 'いき'],
    ['n3-v-0574', 'えがいて'], // 描く かいて / えがいて
    ['n3-v-1195', 'わるぐち'],
    ['n3-v-1745', 'はじ'],
    ['n3-v-1647', 'なんか'],
    ['n2-v-0425', 'きかえます'],
    ['n2-v-1325', 'はやぐち'],
    ['n1-v-1185', 'あいそ'], // 愛想 あいそう / あいそ
    ['n1-v-1286', 'いそん'],
    ['n1-v-1018', 'きょうそんする'],
    ['n1-v-2282', 'まぬかれた'],
    ['n1-v-1272', 'ゆきちがい'],
    ['n1-v-2513', 'よくぶかい'],
    ['n1-v-0950', 'きそうした'],
    ['n1-v-0889', 'かんざんしながら'],
    ['n1-v-1154', 'しっける'],
    ['n1-v-2623', 'まんにん'],
    ['n1-v-0597', 'うめて'],
  ]
  for (const [id, forbidden] of cases) {
    it(`${id} never offers ${forbidden} as a wrong option`, () => {
      const v = item(id)
      const pool = vocabBy[levelOf(id)]
      for (const seed of SEEDS) {
        const q = kanjiReadingQuestion(v, pool, mulberry32(seed))
        if (!q) continue
        expect(optionTexts(q).filter((_, i) => i !== q.answer), `${id} seed ${seed}`).not.toContain(forbidden)
      }
    })
  }
})

describe('C-021 no wrong kanji option is another spelling of the same word', () => {
  const surfaces = (id: string, seeds = SEEDS) => {
    const v = item(id)
    const pool = vocabBy[levelOf(id)]
    const kanjiPool = [...kanjiCounts(pool).keys()]
    const homophones = homophoneKanji(pool)
    const out = new Set<string>()
    for (const seed of seeds) {
      const q = kanjiWritingQuestion(v, kanjiPool, homophones, mulberry32(seed))
      if (q) optionTexts(q).forEach((o, i) => i !== q.answer && out.add(o))
    }
    return out
  }
  const cases: [string, string[]][] = [
    ['n5-v-0525', ['始め']], // 初め's own alt
    ['n4-v-0593', ['取り換えて']],
    ['n3-v-1970', ['町']],
    ['n3-v-0647', ['川']],
    ['n3-v-1735', ['計って', '量って']],
    ['n3-v-1733', ['測りました', '量りました']],
    ['n3-v-1734', ['計ります', '測ります']],
    ['n3-v-1219', ['生みました']],
    ['n3-v-0562', ['換えた']],
    ['n3-v-0563', ['替えましょう']],
    ['n3-v-0533', ['下ろして']],
    ['n3-v-1715', ['上る']],
    ['n3-v-1962', ['交じって']],
    ['n2-v-1300', ['初めに']],
    ['n2-v-1301', ['始めに']],
    ['n2-v-0188', ['炒る']],
    ['n2-v-0189', ['煎る']],
    ['n2-v-0644', ['探した']],
    ['n1-v-0297', ['貴い']],
    ['n1-v-0298', ['尊い']],
  ]
  for (const [id, forbidden] of cases) {
    it(`${id} never offers ${forbidden.join(' / ')}`, () => {
      const got = surfaces(id)
      for (const f of forbidden) {
        expect(got.has(f), `${id} offers ${f}`).toBe(false)
      }
    })
  }

  it('never offers an alt spelling of the item (generic, all levels)', () => {
    for (const l of LEVELS) {
      const vocab = vocabBy[l]
      const kanjiPool = [...kanjiCounts(vocab).keys()]
      const homophones = homophoneKanji(vocab)
      for (const v of kanjiCandidates(vocab)) {
        if (!v.alt?.length) continue
        const q = kanjiWritingQuestion(v, kanjiPool, homophones, mulberry32(11))
        if (!q) continue
        const wrong = optionTexts(q).filter((_, i) => i !== q.answer)
        for (const a of v.alt) expect(wrong, `${v.id} alt ${a}`).not.toContain(a)
      }
    }
  })
})

describe('C-022 the typed reading accepts every standard reading', () => {
  const ok = (id: string, typed: string) => {
    const q = vocabTypeQuestion(item(id))
    return checkReading(typed, q.reading, q.accept ?? [q.word])
  }
  const cases: [string, string[]][] = [
    ['n5-v-0016', ['あした', 'あす', 'みょうにち']], // 明日
    ['n4-v-0548', ['あす', 'あした']],
    ['n5-v-0485', ['なん', 'なに']], // 何
    ['n5-v-0288', ['し', 'よん']], // 四
    ['n5-v-0297', ['しち', 'なな']], // 七
    ['n5-v-0199', ['きゅう', 'く']], // 九
    ['n5-v-0214', ['く', 'きゅう']],
    ['n5-v-0311', ['じゅう', 'とお']], // 十
    ['n5-v-0709', ['わたくし', 'わたし']], // 私
    ['n5-v-0611', ['まいげつ', 'まいつき']], // 毎月
    ['n5-v-0614', ['まいねん', 'まいとし']],
    ['n3-v-1670', ['にほん', 'にっぽん']], // 日本
    ['n4-v-0576', ['こうじょう', 'こうば']],
    ['n4-v-0280', ['さびしい', 'さみしい']],
    ['n3-v-1936', ['ほお', 'ほほ']],
    ['n2-v-0829', ['しらが', 'はくはつ']],
    ['n2-v-1498', ['ぼくじょう', 'まきば']],
    ['n2-v-0174', ['いっさくじつ', 'おととい']], // 一昨日
    ['n2-v-0175', ['いっさくねん', 'おととし']],
    ['n1-v-1185', ['あいそう', 'あいそ']],
    ['n1-v-0297', ['とうとい', 'たっとい']],
    ['n1-v-2245', ['ほんぶん', 'ほんもん']],
    ['n1-v-1323', ['じょうちょ', 'じょうしょ']],
    ['n1-v-2397', ['めんぼく', 'めんもく']],
    ['n1-v-1518', []],
  ].filter(([, t]) => (t as string[]).length) as [string, string[]][]
  for (const [id, typed] of cases) {
    it(`${id} accepts ${typed.join(', ')}`, () => {
      for (const t of typed) expect(ok(id, t), `${id} ${t}`).toBe(true)
    })
  }

  // The prompt shows the meaning, so the reading of another word written the same way is wrong.
  const different: [string, string][] = [
    ['n3-v-1673', 'ひとけ'], // 人気 popularity
    ['n1-v-2665', 'にんき'], // 人気 sign of life
    ['n5-v-0057', 'ついたち'], // 一日 one day
    ['n5-v-0409', 'いちにち'], // 一日 first of the month
    ['n3-v-0493', 'たいか'], // 大家 landlord
    ['n5-v-0560', 'じん'], // 人 person
    ['n4-v-0130', 'あく'], // 開く to hold (a meeting)
  ]
  for (const [id, typed] of different) {
    it(`${id} still rejects ${typed}, the reading of a different word`, () => {
      expect(ok(id, typed)).toBe(false)
    })
  }

  it('keeps the stored reading as the model answer and still rejects a wrong reading', () => {
    const q = vocabTypeQuestion(item('n5-v-0016'))
    expect(q.reading).toBe('あした')
    expect(ok('n5-v-0016', 'あしす')).toBe(false)
    expect(ok('n5-v-0016', 'きのう')).toBe(false)
  })

  it('accepts the item word and its alt spellings typed with a Japanese keyboard', () => {
    expect(ok('n5-v-0525', '始め')).toBe(true) // 初め alt 始め
    expect(ok('n5-v-0525', '初め')).toBe(true)
  })
})

describe('C-023 grammar pattern wrong options are never near-synonymous', () => {
  const pairs: [string, string][] = [
    ['n2-g-019', 'n2-g-037'],
    ['n2-g-023', 'n2-g-025'],
    ['n2-g-009', 'n2-g-040'],
    ['n2-g-049', 'n2-g-105'],
    ['n2-g-050', 'n2-g-105'],
    ['n2-g-051', 'n2-g-105'],
    ['n2-g-027', 'n2-g-129'],
    ['n2-g-061', 'n2-g-065'],
    ['n2-g-036', 'n2-g-067'],
    ['n3-g-019', 'n3-g-021'],
    ['n5-g-041', 'n5-g-055'],
  ]
  const point = (id: string) => grammarBy[levelOf(id)].find((p) => p.id === id)!
  const wrongMeanings = (target: string, seed: number) => {
    const pool = grammarBy[levelOf(target)]
    const q = grammarPatternQuestion(point(target), pool, mulberry32(seed))
    return optionTexts(q).filter((_, i) => i !== q.answer)
  }
  for (const [a, b] of pairs) {
    it(`${a} and ${b} are never offered against each other`, () => {
      for (const seed of SEEDS) {
        const mb = `${point(b).meaning.en} / ${point(b).meaning.zhHant}`
        const ma = `${point(a).meaning.en} / ${point(a).meaning.zhHant}`
        expect(wrongMeanings(a, seed), `${a} seed ${seed}`).not.toContain(mb)
        expect(wrongMeanings(b, seed), `${b} seed ${seed}`).not.toContain(ma)
      }
    })
  }

  it('excludes a point that lists the target as similar, in every level', () => {
    for (const l of LEVELS) {
      const pool = grammarBy[l]
      for (const p of pool) {
        const q = grammarPatternQuestion(p, pool, mulberry32(5))
        const wrong = optionTexts(q).filter((_, i) => i !== q.answer)
        for (const o of pool.filter((x) => x.id !== p.id && (x.similar.includes(p.id) || p.similar.includes(x.id)))) {
          expect(wrong, `${p.id} vs ${o.id}`).not.toContain(`${o.meaning.en} / ${o.meaning.zhHant}`)
        }
      }
    }
  })
})

describe('C-024 kanji meaning wrong options never share a meaning', () => {
  it('崎 never offers 岬 (identical Chinese gloss)', () => {
    const pool = kanjiBy.n1
    const k = pool.find((x) => x.char === '崎')!
    for (const seed of SEEDS) {
      const q = kanjiMeaningQuestion(k, pool, mulberry32(seed))
      if (!q) continue
      const misu = pool.find((x) => x.char === '岬')!
      const bad = `${misu.meanings.en.join(', ')} / ${misu.meanings.zhHant.join('、')}`
      expect(optionTexts(q).filter((_, i) => i !== q.answer)).not.toContain(bad)
    }
  })

  it('never offers a kanji that shares any meaning in either language', () => {
    for (const l of LEVELS) {
      const pool = kanjiBy[l]
      for (const k of pool) {
        const q = kanjiMeaningQuestion(k, pool, mulberry32(9))
        if (!q) continue
        const wrong = optionTexts(q).filter((_, i) => i !== q.answer)
        for (const o of pool.filter((x) => x.id !== k.id)) {
          const shares =
            o.meanings.en.some((m) => k.meanings.en.includes(m)) || o.meanings.zhHant.some((m) => k.meanings.zhHant.includes(m))
          if (shares) expect(wrong, `${k.char} vs ${o.char}`).not.toContain(`${o.meanings.en.join(', ')} / ${o.meanings.zhHant.join('、')}`)
        }
      }
    }
  })
})
