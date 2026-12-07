/**
 * Regression tests for the logic findings M-043, M-044, M-050 to M-059, M-061, M-080, M-097, M-099, M-100 (M-060 / M-098 are UI-only) of REVIEW.md.
 * Each test fails on the code as it was when the review was written.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { POS, KanjiFileSchema, VocabItemSchema, type Kanji, type VocabItem } from '../src/data/schema.ts'
import { conjugate, isUsedForm } from '../src/lib/conjugate.ts'
import { conjGroupQuestion, drillAnswer, groupReason } from '../src/lib/conjDrill.ts'
import { conjReference } from '../src/data/conjugation.ts'
import {
  buildCheckpoint,
  contextQuestion,
  kanjiCandidates,
  kanjiCounts,
  kanjiWritingQuestion,
  homophoneKanji,
  mutateReading,
  type LevelContent,
} from '../src/lib/checkpoint.ts'
import { checkReading, normalizeKana, romaji } from '../src/lib/kana.ts'
import { kanjiInWordWritingQuestion } from '../src/lib/kanjiDrill.ts'
import { listeningView } from '../src/lib/reading.ts'
import { matchQuestion, pickDistractors, sharesMeaning } from '../src/lib/questions.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { PASS_SHARE, doneKey, stepLink, stepProgress, type PathInput } from '../src/lib/path.ts'
import { isVerbPos, verbGroupOf, wordClassProblems, conjugableOf } from '../src/lib/wordClass.ts'
import { n5 } from './helpers.ts'

const read = (path: string): unknown => JSON.parse(readFileSync(fileURLToPath(new URL(`../src/data/${path}`, import.meta.url)), 'utf8'))
const loadVocab = (lv: string): VocabItem[] => z.array(VocabItemSchema).parse(read(`vocab/${lv}.json`))
const LEVELS = ['n5', 'n4', 'n3', 'n2', 'n1']
const vocabBy = Object.fromEntries(LEVELS.map((l) => [l, loadVocab(l)])) as Record<string, VocabItem[]>
const allVocab = LEVELS.flatMap((l) => vocabBy[l])
const byId = (id: string): VocabItem => {
  const v = allVocab.find((x) => x.id === id)
  if (!v) throw new Error(`no ${id}`)
  return v
}
const loadKanji = (lv: string): Kanji[] => KanjiFileSchema.parse(read(`kanji/${lv}.json`)).kanji

describe('M-043 potential forms of verbs that happen by themselves', () => {
  it('are not offered for 降る, 咲く, 故障する, and 開く(あく) is told from 開く(ひらく)', () => {
    expect(isUsedForm('降る', 'potential', 'ふる')).toBe(false)
    expect(isUsedForm('咲く', 'potential', 'さく')).toBe(false)
    expect(isUsedForm('故障する', 'potential', 'こしょうする')).toBe(false)
    expect(isUsedForm('開く', 'potential', 'あく')).toBe(false)
    expect(isUsedForm('開く', 'potential', 'ひらく')).toBe(true)
    expect(isUsedForm('空く', 'potential', 'すく')).toBe(false)
    expect(isUsedForm('倒れる', 'potential', 'たおれる')).toBe(true)
  })

  it('the drill does not ask 降る → 降れる but still asks 開く(ひらく) → 開ける', () => {
    const c = (id: string) => conjugableOf(byId(id), 'verb')!
    expect(drillAnswer(c('n5-v-0584'), 'potential')).toBeUndefined()
    expect(drillAnswer(c('n5-v-0009'), 'potential')).toBeUndefined()
    expect(drillAnswer(c('n4-v-0130'), 'potential')?.word).toBe('開ける')
  })
})

describe('M-044 〜ずる verbs are サ変 (vz) verbs', () => {
  const IDS = ['n2-v-0841', 'n2-v-0408', 'n2-v-0245', 'n2-v-1094', 'n2-v-1584', 'n2-v-1720', 'n2-v-0804', 'n2-v-0987', 'n1-v-2176', 'n1-v-0653', 'n1-v-0726', 'n1-v-1115']

  it('the engine conjugates 信ずる asked as Group 3 like 信じる', () => {
    expect(conjugate('信ずる', 'しんずる', 3, 'masu')?.word).toBe('信じます')
    expect(conjugate('信ずる', 'しんずる', 3, 'potential')?.word).toBe('信じられる')
    expect(conjugate('信ずる', 'しんずる', 3, 'passive')?.word).toBe('信じられる')
    expect(conjugate('信ずる', 'しんずる', 3, 'ba')?.word).toBe('信ずれば')
  })

  it('the 12 entries are stored as vz / Group 3 and pass the word-class check', () => {
    expect(POS as readonly string[]).toContain('vz')
    for (const id of IDS) {
      const v = byId(id)
      expect(v.pos, id).toContain('vz')
      expect(v.pos, id).not.toContain('v1')
      expect(v.verbGroup, id).toBe(3)
      expect(wordClassProblems(v), id).toEqual([])
    }
    expect(verbGroupOf(['vz'] as never)).toBe(3)
    expect(isVerbPos(['vz'] as never)).toBe(true)
  })

  it('the drill keeps right answers and the reason', () => {
    const v = byId('n2-v-0841')
    const c = conjugableOf(v, 'verb')!
    expect(c.group).toBe(3)
    expect(drillAnswer(c, 'masu')?.word).toBe('信じます')
    expect(drillAnswer(c, 'dict')).toBeUndefined()
    expect(groupReason(c)).toEqual(conjReference.exceptions.zuru)
    expect(conjGroupQuestion(v, c)).toBeUndefined()
  })
})

describe('M-050 … M-054 near-synonyms are not wrong options', () => {
  const PAIRS: [string, string][] = [
    ['n4-v-0439', 'n4-v-0655'], // 妻 wife / 家内 (my) wife
    ['n4-v-0629', 'n4-v-0269'],
    ['n4-v-0182', 'n4-v-0265'],
    ['n4-v-0456', 'n4-v-0333'], // あげる / 差し上げる
    ['n4-v-0212', 'n4-v-0231'],
    ['n4-v-0085', 'n4-v-0148'],
    ['n3-v-0538', 'n3-v-0685'], // 温度 / 気温
    ['n3-v-0116', 'n3-v-1758'],
    ['n3-v-1830', 'n3-v-2094'],
    ['n2-v-0703', 'n2-v-0972'],
    ['n1-v-1747', 'n1-v-2351'],
    ['n1-v-0299', 'n1-v-1595'],
    ['n5-v-0009', 'n5-v-0010'], // 開く / 開ける
    ['n5-v-0042', 'n5-v-0365'], // あれ / それ
    ['n5-v-0343', 'n5-v-0155'], // 生徒 / 学生
  ]
  it('sharesMeaning recognises the pairs the review lists', () => {
    for (const [a, b] of PAIRS) {
      expect(sharesMeaning(byId(a), byId(b)), `${a} ${b}`).toBe(true)
      expect(sharesMeaning(byId(b), byId(a)), `${b} ${a}`).toBe(true)
    }
  })

  it('pickDistractors never draws the partner, and still finds three options', () => {
    for (const [a, b] of PAIRS) {
      const level = a.slice(0, 2)
      const pool = vocabBy[level]
      for (let seed = 1; seed <= 25; seed++) {
        const opts = pickDistractors(byId(a), pool, 3, mulberry32(seed))
        expect(opts.map((o) => o.id), `${a} seed ${seed}`).not.toContain(b)
        expect(opts).toHaveLength(3)
      }
    }
  })

  it('a matching game never holds both words of a pair', () => {
    for (const [a, b] of PAIRS) {
      const items = [byId(a), byId(b), ...vocabBy[a.slice(0, 2)].slice(0, 12)]
      for (let seed = 1; seed <= 10; seed++) {
        const ids = matchQuestion(items, mulberry32(seed)).itemIds
        expect(ids.includes(a) && ids.includes(b), `${a} ${b}`).toBe(false)
      }
    }
  })

  it('does not exclude words that merely share a bracketed note (着る / はく)', () => {
    const wear = vocabBy.n5.filter((v) => v.word === '着る' || v.word === '脱ぐ')
    expect(wear.length).toBe(2)
    expect(sharesMeaning(wear[0], wear[1])).toBe(false)
  })
})

describe('M-055 / M-097 one SRS step per card per day', () => {
  const store = new Map<string, string>()
  const fake = {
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
    vi.stubGlobal('localStorage', fake)
    vi.stubGlobal('window', Object.assign(new EventTarget(), { localStorage: fake }))
  })

  it('three correct answers on one day leave interval 1 and due tomorrow', async () => {
    const { useProgress } = await import('../src/store/progress.ts')
    const { dayNumber } = await import('../src/lib/srs.ts')
    for (let i = 0; i < 3; i++) useProgress.getState().answer(['w'], 4)
    const c = useProgress.getState().cards.w
    expect(c.iv).toBe(1)
    expect(c.reps).toBe(1)
    expect(c.due).toBe(dayNumber() + 1)
  })

  it('a wrong answer still applies and a due card is reviewed', async () => {
    const { useProgress } = await import('../src/store/progress.ts')
    const { dayNumber } = await import('../src/lib/srs.ts')
    useProgress.getState().answer(['w'], 4)
    useProgress.getState().answer(['w'], 1)
    expect(useProgress.getState().cards.w.lapses).toBe(1)
    expect(useProgress.getState().mistakes.w.n).toBe(1)
    // a card that is due today moves on
    useProgress.setState({ cards: { d: { ef: 2.5, iv: 1, reps: 1, due: dayNumber(), lapses: 0 } } })
    useProgress.getState().answer(['d'], 4)
    expect(useProgress.getState().cards.d.reps).toBe(2)
    expect(useProgress.getState().cards.d.iv).toBe(6)
  })

  it('a correct answer still clears the mistake and counts the day', async () => {
    const { useProgress } = await import('../src/store/progress.ts')
    useProgress.getState().answer(['w'], 1)
    useProgress.getState().answer(['w'], 4, { clearMistake: true })
    expect(useProgress.getState().mistakes.w).toBeUndefined()
    expect(Object.values(useProgress.getState().days)[0]).toBe(2)
  })
})

describe('M-056 wrong readings keep plausible shapes', () => {
  // Readings of compounds: the long vowel or small っ may not be added in the middle.
  const SAMPLES = ['がつ', 'おんがく', 'がいこくじん', 'しゅくだい', 'れきし', 'ぶんか', 'しゅじゅつ', 'でんりょく', 'こども', 'つくえ', 'ねこ']
  it('never adds a stray う or っ', () => {
    for (const r of SAMPLES) {
      for (const m of mutateReading(r)) {
        const chars = [...m]
        if (chars.length !== [...r].length + 1) continue
        for (let i = 0; i < chars.length; i++) {
          const without = [...chars.slice(0, i), ...chars.slice(i + 1)].join('')
          if (without !== r) continue
          const added = chars[i]
          const ok = added === 'う' && (i > 0 && 'ゃゅょ'.includes(chars[i - 1]) || [...r].length === 1)
          expect(ok, `${r} → ${m}`).toBe(true)
        }
      }
    }
  })
  it('still offers voicing changes and the long vowel of a short reading', () => {
    expect(mutateReading('がつ')).toContain('かつ')
    expect(mutateReading('しゅ')).toContain('しゅう')
    expect(mutateReading('こう')).toContain('こ')
  })
})

describe('M-057 kanji writing options', () => {
  const content = (lv: string, below: string[] = []): LevelContent => ({
    level: lv.toUpperCase() as LevelContent['level'],
    vocab: vocabBy[lv],
    grammar: [],
    checkpoint: null,
    kanji: [...below.flatMap(loadKanji), ...loadKanji(lv)],
  })
  it('compounds get homophone kanji per kanji, not random ones', () => {
    const c = content('n4', ['n5'])
    const v = byId('n4-v-0477') // 高校 こうこう
    const kanji = c.kanji as Kanji[]
    // kanji of the table whose reading is こう: 校, 高, 工, 口, 行, 後 ... any of them replaces one kanji
    const kou = new Set(kanji.filter((k) => k.on.some((o) => o === 'コウ')).map((k) => k.char))
    expect(kou.size).toBeGreaterThan(4)
    const pool = [...kanjiCounts(vocabBy.n4).keys()]
    let wrong = 0
    let homophone = 0
    for (let seed = 1; seed <= 60; seed++) {
      const q = kanjiWritingQuestion(v, pool, homophoneKanji(vocabBy.n4), mulberry32(seed), kanji)
      if (!q) continue
      const opts = q.options.map((o) => (o.t === 'ja' ? o.furi : ''))
      opts.forEach((o, i) => {
        if (i === q.answer) return
        wrong++
        if ([...o].every((ch) => kou.has(ch))) homophone++
      })
    }
    expect(wrong).toBeGreaterThan(30)
    expect(homophone / wrong).toBeGreaterThan(0.6)
  })

  it('the kanji drill replaces the drilled kanji in at least two wrong options', () => {
    const kanji = loadKanji('n4')
    const vmap = new Map(vocabBy.n4.map((v) => [v.id, v]))
    let questions = 0
    let bad = 0
    for (const k of kanji) {
      for (let seed = 1; seed <= 3; seed++) {
        const q = kanjiInWordWritingQuestion(k, vmap, mulberry32(seed))
        if (!q) continue
        questions++
        const wrong = q.options.filter((_, i) => i !== q.answer).map((o) => (o.t === 'ja' ? o.furi : ''))
        if (wrong.filter((o) => !o.includes(k.char)).length < 2) bad++
      }
    }
    expect(questions).toBeGreaterThan(50)
    expect(bad).toBe(0)
  })
})

describe('M-058 context questions', () => {
  const fine = (v: VocabItem): string => {
    const p = v.pos
    if (p.includes('adj-i')) return 'i'
    if (p.includes('adj-na')) return 'na'
    if (p.includes('adj-pn')) return 'pn-adj'
    if (p.some((x) => ['v1', 'v5', 'vk', 'vz'].includes(x)) || (p.includes('vs') && !p.includes('n'))) return 'verb'
    if (p.includes('n')) return 'n'
    if (p.includes('pn')) return 'pron'
    if (p.includes('num')) return 'num'
    if (p.includes('ctr')) return 'ctr'
    if (p.includes('adj-no')) return 'adj-no'
    if (p.includes('adv')) return 'adv'
    return 'other'
  }
  it('wrong options have the class of the answer and are not affixes', () => {
    const pool = n5.vocab
    let wrong = 0
    let other = 0
    let affix = 0
    for (const v of pool) {
      for (let seed = 1; seed <= 2; seed++) {
        const q = contextQuestion(v, pool, mulberry32(seed))
        if (!q) continue
        const opts = q.options.map((o) => (o.t === 'ja' ? o.furi : ''))
        // find the vocabulary entries behind the options by their written form
        opts.forEach((o, i) => {
          const plain = o.replace(/\{([^|}]*)\|[^}]*\}/g, '$1')
          if (plain.includes('〜')) affix++
          if (i === q.answer) return
          const entry = pool.find((p) => p.word.replace(/〜/g, '') === plain && !p.word.includes('〜')) ?? pool.find((p) => p.word === plain)
          if (!entry) return
          wrong++
          if (fine(entry) !== fine(v)) other++
        })
      }
    }
    expect(wrong).toBeGreaterThan(500)
    expect(affix).toBe(0)
    expect(other / wrong).toBeLessThan(0.08)
  })
})

describe('M-059 / M-080 typing the romaji the site shows', () => {
  it('accepts the romaji of every vocabulary reading', () => {
    const failures: string[] = []
    for (const v of allVocab) {
      const r = v.reading.replace(/〜/g, '')
      if (!r) continue
      if (!checkReading(romaji(r), r)) failures.push(`${v.id} ${r} ${romaji(r)}`)
    }
    expect(failures.slice(0, 15), `${failures.length} readings reject the site's romaji`).toEqual([])
  })
  it('accepts づ / ぢ, っち and ー examples', () => {
    expect(checkReading('katazukeru', 'かたづける')).toBe(true)
    expect(checkReading('katadukeru', 'かたづける')).toBe(true)
    expect(checkReading('netchuu', 'ねっちゅう')).toBe(true)
    expect(checkReading('kinyoubi', 'きんようび')).toBe(true)
    expect(checkReading('roomaji', 'ローマじ')).toBe(true)
    expect(checkReading('kizuku', 'きづく')).toBe(true)
  })
  it('does not turn a wrong answer into a right one', () => {
    expect(checkReading('katasukeru', 'かたづける')).toBe(false)
    expect(checkReading('kinyobi', 'きんようび')).toBe(false)
  })
  it('keeps a typographic apostrophe as the n separator (M-080)', () => {
    expect(normalizeKana("kin’en")).toBe('きんえん')
    expect(normalizeKana("kin'en")).toBe('きんえん')
    expect(normalizeKana('kin‘en')).toBe('きんえん')
  })
})

describe('M-061 the conjugation step of a path', () => {
  const input = (done: Record<string, unknown>): PathInput => ({
    level: 'N4', vocab: [], grammar: [], kanji: [], reading: null, listening: [], cards: {}, done, checkpointPassed: false,
  })
  it('links to the drill with the level of the path', () => {
    expect(stepLink({ kind: 'conjugation' } as never, 'N4')).toContain('/conjugation/drill')
    expect(stepLink({ kind: 'conjugation' } as never, 'N4')).toContain('level=N4')
  })
  it('is complete with the key of the level', () => {
    expect(stepProgress({ kind: 'conjugation' } as never, input({ [doneKey.conj('N4')]: { at: 1 } })).complete).toBe(true)
    expect(stepProgress({ kind: 'conjugation' } as never, input({})).complete).toBe(false)
    expect(PASS_SHARE).toBe(0.8)
  })
})

describe('M-099 listening choices without a voice', () => {
  it('shows the choices and the transcript in an exam when no Japanese voice exists', () => {
    const clip = { spokenOptions: true }
    expect(listeningView(clip, { revealed: false, exam: true, hasVoice: false })).toEqual({ hideOptions: false, transcript: true })
    expect(listeningView(clip, { revealed: false, exam: true, hasVoice: true })).toEqual({ hideOptions: true, transcript: false })
    expect(listeningView(clip, { revealed: true, exam: true, hasVoice: true })).toEqual({ hideOptions: false, transcript: true })
    expect(listeningView(undefined, { revealed: false, exam: true, hasVoice: false }).hideOptions).toBe(false)
  })
})

describe('M-100 kanji compounds from the level and the levels below', () => {
  it('every kanji with a word at its level or an easier one lists a compound', () => {
    const missing: string[] = []
    for (const [i, lv] of LEVELS.entries()) {
      const words = LEVELS.slice(0, i + 1).flatMap((l) => vocabBy[l])
      for (const k of loadKanji(lv)) {
        const has = words.some((w) => w.word.includes(k.char))
        if (has && k.compounds.length === 0) missing.push(`${lv} ${k.char}`)
        for (const id of k.compounds) {
          const w = byId(id)
          expect(w.word.includes(k.char), `${k.id} ${id}`).toBe(true)
          expect(LEVELS.indexOf(w.level.toLowerCase()), `${k.id} ${id}`).toBeLessThanOrEqual(i)
        }
      }
    }
    expect(missing.slice(0, 10), `${missing.length} kanji without a compound`).toEqual([])
  })
})

void buildCheckpoint
void kanjiCandidates
void verbGroupOf
