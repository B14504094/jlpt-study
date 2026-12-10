/** Batch 2 kinds: tracing (stroke matcher), building a kanji from its parts, memory pairs and the speed round. */
import { describe, expect, it } from 'vitest'
import type { Kanji, StrokeFile, VocabItem } from '../src/data/schema.ts'
import { buildExport, parseExport } from '../src/lib/backup.ts'
import { buildKanaSession } from '../src/lib/kanaDrill.ts'
import { kanjiMeaning, kanjiReadings } from '../src/lib/kanjiDrill.ts'
import {
  buildKanjiPractice,
  cardReading,
  kanjiMemoryQuestion,
  kanjiWriteQuestion,
  maskedMeaning,
  partsCorrect,
  partsQuestion,
  PARTS_TILES,
  vocabMemoryQuestion,
  type KanjiParts,
} from '../src/lib/kanjiPractice.ts'
import { buildMistakesPractice } from '../src/lib/practiceSession.ts'
import { isGame, typePrefs } from '../src/lib/practiceTypes.ts'
import { positionIn } from '../src/lib/practiceGen.ts'
import { meaningText, sharesMeaning } from '../src/lib/questions.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { kanjiShareMeaning, speedKanji, speedPool, speedVocab, SPEED_MIN_ITEMS } from '../src/lib/speedRound.ts'
import { judgeStroke, lengthOf, MIN_DIRECTION_LENGTH, pathPoints, strokeShape, type Pt } from '../src/lib/strokes.ts'
import { kanjiLessonsNeeded, sourceTypes, typesForMode } from '../src/lib/customQuiz.ts'
import { DEFAULT_SETTINGS } from '../src/store/settings.ts'
import { useProgress } from '../src/store/progress.ts'
import { partsFromSvg } from '../scripts/lib/kanjiParts.ts'
import { dataFile, levelFiles } from './helpers.ts'

const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'] as const
const files = Object.fromEntries(LEVELS.map((l) => [l, levelFiles(l)])) as Record<(typeof LEVELS)[number], ReturnType<typeof levelFiles>>
const parts = dataFile<KanjiParts>('kanjiParts.json')
const kana = dataFile<StrokeFile>('strokes/kana.json')
const lessonsOf = <T extends { lesson: number }>(xs: readonly T[]) => [...new Set(xs.map((x) => x.lesson))].sort((a, b) => a - b)

// ---------- strokes ----------

describe('stroke matcher', () => {
  const ichi = kana['い'] ?? Object.values(kana)[0]
  const shapes = (s: readonly string[]) => s.map((d) => strokeShape(d))

  it('parses absolute and relative paths with curves', () => {
    const abs = pathPoints('M10,10 L20,10 C30,10 40,20 40,30')
    const rel = pathPoints('M10,10 l10,0 c10,0 20,10 20,20')
    expect(abs.at(-1)).toEqual({ x: 40, y: 30 })
    expect(rel.at(-1)!.x).toBeCloseTo(40)
    expect(rel.at(-1)!.y).toBeCloseTo(30)
    expect(lengthOf(pathPoints('M0,0 H10 V10'))).toBeCloseTo(20)
  })

  it('accepts each stroke drawn as it is, in order', () => {
    shapes(ichi).forEach((p, i) => expect(judgeStroke(p, ichi, i)).toEqual({ ok: true }))
  })

  it('flags a stroke drawn backwards as direction', () => {
    const long = ichi.findIndex((d) => lengthOf(strokeShape(d)) >= MIN_DIRECTION_LENGTH * 2)
    const back = [...strokeShape(ichi[long])].reverse()
    expect(judgeStroke(back, ichi, long)).toEqual({ ok: false, why: 'direction', stroke: long })
  })

  it('flags a later stroke drawn first as order', () => {
    const ten = files.N5.strokes['十'] ?? files.N5.strokes[files.N5.kanji[0].char]
    expect(judgeStroke(strokeShape(ten[1]), ten, 0)).toMatchObject({ ok: false, why: 'order', stroke: 1 })
  })

  it('a scribble is the wrong shape', () => {
    const scribble: Pt[] = Array.from({ length: 30 }, (_, i) => ({ x: 100 - (i % 2) * 90, y: 5 + i * 3 }))
    expect(judgeStroke(scribble, ichi, 0)).toEqual({ ok: false, why: 'shape', stroke: 0 })
  })

  it('a dot may be drawn either way', () => {
    const dots = Object.entries(kana).flatMap(([, s]) => s.map((d, i) => ({ s, i, p: strokeShape(d) }))).filter((x) => lengthOf(x.p) < MIN_DIRECTION_LENGTH)
    expect(dots.length).toBeGreaterThan(0)
    for (const { s, i, p } of dots.slice(0, 20)) expect(judgeStroke([...p].reverse(), s, i).ok).toBe(true)
  })
})

describe('fuzz: strokes of every kana and kanji', () => {
  const all: [string, readonly string[]][] = [...Object.entries(kana), ...LEVELS.flatMap((l) => Object.entries(files[l].strokes))]

  it('every stroke drawn exactly is accepted, in order', () => {
    const bad: string[] = []
    for (const [c, s] of all) s.forEach((d, i) => judgeStroke(strokeShape(d), s, i).ok || bad.push(`${c}#${i + 1}`))
    expect(bad).toEqual([])
  })

  it('a long stroke drawn backwards is never accepted (at most a handful pass as a fit of the same shape)', () => {
    const missed: string[] = []
    for (const [c, s] of all)
      s.forEach((d, i) => {
        const p = strokeShape(d)
        if (lengthOf(p) < MIN_DIRECTION_LENGTH * 2) return
        if (judgeStroke([...p].reverse(), s, i).ok) missed.push(`${c}#${i + 1}`)
      })
    // A stroke that is its own reverse (a closed loop) cannot show its direction.
    expect(missed.length).toBeLessThanOrEqual(2)
  })

  it('every stroke but the first, drawn first, is flagged', () => {
    let passed = 0
    for (const [, s] of all) for (let j = 1; j < s.length; j++) if (judgeStroke(strokeShape(s[j]), s, 0).ok) passed++
    expect(passed).toBe(0)
  })
})

// ---------- parts ----------

describe('kanji parts', () => {
  it('reads the first split of a KanjiVG file and merges a part split around another', () => {
    const svg = `<svg><g id="kvg:StrokePaths_04f11"><g id="kvg:04f11" kvg:element="休">
      <g id="kvg:04f11-g1" kvg:element="亻" kvg:position="left"><path id="kvg:04f11-s1" d="M1,1"/><path id="kvg:04f11-s2" d="M1,1"/></g>
      <g id="kvg:04f11-g2" kvg:element="木" kvg:position="right"><path id="kvg:04f11-s3" d="M1,1"/><path d="M1,1"/><path d="M1,1"/><path d="M1,1"/></g>
    </g></g></svg>`
    expect(partsFromSvg(svg, '休')).toEqual(['亻', '木'])
    const split = `<svg><g id="kvg:056fd" kvg:element="国">
      <g kvg:element="囗" kvg:part="1"><path d="M1,1"/><path d="M1,1"/></g>
      <g kvg:element="玉"><path d="M1,1"/></g>
      <g kvg:element="囗" kvg:part="2"><path d="M1,1"/></g>
    </g></svg>`
    expect(partsFromSvg(split, '国')).toEqual(['囗', '玉'])
  })

  it('gives nothing when a stroke belongs to no named part', () => {
    const loose = `<svg><g id="kvg:0672c" kvg:element="本"><g kvg:element="木"><path d="M1,1"/></g><path d="M1,1"/></g></svg>`
    expect(partsFromSvg(loose, '本')).toBeUndefined()
    // A stroke in a group with no name is loose too.
    expect(partsFromSvg(loose.replace('</g><path d="M1,1"/></g>', '</g><g><path d="M1,1"/></g></g>'), '本')).toBeUndefined()
    // The same file with the loose stroke inside a named part does split.
    expect(partsFromSvg(loose.replace('</g><path d="M1,1"/></g>', '</g><g kvg:element="一"><path d="M1,1"/></g></g>'), '本')).toEqual(['木', '一'])
  })

  it('the data file splits common kanji as expected', () => {
    expect(parts['休']).toEqual(['亻', '木'])
    expect(parts['語']).toEqual(['言', '吾'])
  })

  it('checks the picked tiles in any order', () => {
    const k = files.N5.kanji.find((x) => x.char === '休')!
    const q = partsQuestion(k, parts, files.N5.kanji, mulberry32(1))!
    expect(partsCorrect(q, [...q.answer].reverse())).toBe(true)
    expect(partsCorrect(q, q.answer.slice(0, 1))).toBe(false)
    const wrong = [0, 1, 2, 3, 4, 5].find((i) => !q.answer.includes(i))!
    expect(partsCorrect(q, [...q.answer, wrong])).toBe(false)
  })

  it('hides the kanji in its meaning', () => {
    const k = { ...files.N5.kanji[0], char: '間', tw: undefined, meanings: { en: ['interval'], zhHant: ['之間', '空間'] } } as Kanji
    expect(maskedMeaning(k).zhHant).not.toContain('間')
  })
})

describe('fuzz: building every kanji of every lesson', () => {
  for (const l of LEVELS) {
    it(`${l}: one right set of tiles, wrong tiles only from parts, the kanji never shown`, () => {
      const { kanji } = files[l]
      let made = 0
      for (const lesson of lessonsOf(kanji)) {
        const taught = kanji.filter((k) => k.lesson <= lesson)
        for (const k of kanji.filter((x) => x.lesson === lesson)) {
          const q = partsQuestion(k, parts, taught, mulberry32(k.id.length * 31 + lesson))
          if (!q) continue
          made++
          const own = parts[k.char]
          expect(q.tiles).toHaveLength(PARTS_TILES)
          expect(new Set(q.tiles).size).toBe(PARTS_TILES)
          expect(q.answer.map((i) => q.tiles[i]).sort()).toEqual([...own].sort())
          expect(q.tiles).not.toContain(k.char)
          // Exactly one set is right: no wrong tile is also one of the kanji's parts.
          expect(q.tiles.filter((t) => own.includes(t))).toHaveLength(own.length)
          const text = maskedMeaning(k)
          expect(text.en + text.zhHant).not.toContain(k.char)
        }
      }
      expect(made).toBeGreaterThan(0)
    })
  }
})

// ---------- tracing questions ----------

describe('tracing questions', () => {
  it('a kanji is traced with its own strokes, tracked as the kanji', () => {
    const k = files.N5.kanji[0]
    const q = kanjiWriteQuestion(k, files.N5.strokes)!
    expect(q.itemIds).toEqual([k.id])
    expect(q.strokes).toEqual(files.N5.strokes[k.char])
  })

  it('the kana drill traces single kana that have strokes', () => {
    const qs = buildKanaSession({ scripts: ['hiragana', 'katakana'], groups: ['seion', 'dakuon', 'handakuon', 'yoon'], mode: 'write', size: 40, strokes: kana }, mulberry32(3))
    expect(qs.length).toBeGreaterThan(0)
    for (const q of qs) {
      expect(q.kind).toBe('write')
      if (q.kind === 'write') {
        expect([...q.char]).toHaveLength(1)
        expect(q.strokes).toEqual(kana[q.char])
      }
    }
  })

  it('a youon is not traced as one character, even with strokes for it', () => {
    const qs = buildKanaSession({ scripts: ['hiragana'], groups: ['yoon'], mode: 'write', size: 40, strokes: { ...kana, きゃ: ['M1,1 L50,50'] } }, mulberry32(3))
    expect(qs.map((q) => (q.kind === 'write' ? q.char : ''))).not.toContain('きゃ')
  })

  it('without strokes the kana drill has nothing to trace', () => {
    expect(buildKanaSession({ scripts: ['hiragana'], groups: ['seion'], mode: 'write', size: 10 }, mulberry32(3))).toEqual([])
  })
})

// ---------- memory ----------

describe('fuzz: memory pairs', () => {
  for (const l of LEVELS) {
    it(`${l}: every card has exactly one partner`, () => {
      const { kanji, vocab } = files[l]
      for (const lesson of lessonsOf(kanji)) {
        const own = kanji.filter((k) => k.lesson === lesson)
        const q = kanjiMemoryQuestion(own, mulberry32(lesson))
        if (own.length >= 6) expect(q).toBeDefined()
        if (!q) continue
        expect(q.pairs.length).toBeGreaterThanOrEqual(4)
        const chosen = q.pairs.map((p) => own.find((k) => k.id === p.itemId)!)
        expect(new Set(chosen.map((k) => k.char)).size).toBe(chosen.length)
        // A reading card fits only its own kanji.
        for (const k of chosen) for (const o of chosen) if (o !== k) expect(kanjiReadings(o)).not.toContain(kanjiReadings({ ...k, on: [cardReading(k)!], kun: [] })[0])
      }
      for (const lesson of lessonsOf(vocab)) {
        const words = vocab.filter((w) => w.lesson === lesson)
        const q = vocabMemoryQuestion(words, mulberry32(lesson))
        if (!q) continue
        const ws = q.pairs.map((p) => words.find((w) => w.id === p.itemId)!)
        for (const a of ws) for (const b of ws) if (a !== b) expect(sharesMeaning(a, b)).toBe(false)
      }
    })
  }
})

// ---------- speed round ----------

describe('fuzz: speed round', () => {
  for (const l of LEVELS) {
    it(`${l}: each item has exactly one right answer`, () => {
      const { kanji, vocab, path } = files[l]
      const order = (kind: 'vocab' | 'kanji') => (n: number) => positionIn(path, `${kind}:${n}`)
      for (const lesson of lessonsOf(vocab)) {
        const pool = speedPool(vocab, lesson, order('vocab'))
        for (const w of pool) expect(order('vocab')(w.lesson)).toBeLessThanOrEqual(order('vocab')(lesson))
        const byId = new Map(pool.map((w) => [w.id, w]))
        for (const it of speedVocab(pool, mulberry32(lesson), 40)) {
          const w = byId.get(it.itemId)!
          const own = JSON.stringify((it.options ?? [it.claim])[it.options ? it.answer : 0])
          if (it.options) {
            const other = pool.find((o) => JSON.stringify(speedVocabMeaning(o)) === JSON.stringify(it.options![1 - it.answer]))!
            expect(other.id).not.toBe(w.id)
            expect(sharesMeaning(w, other)).toBe(false)
            expect(own).toBe(JSON.stringify(speedVocabMeaning(w)))
          } else if (it.answer === 1) {
            const other = pool.find((o) => JSON.stringify(speedVocabMeaning(o)) === JSON.stringify(it.claim))!
            expect(sharesMeaning(w, other)).toBe(false)
          } else expect(JSON.stringify(it.claim)).toBe(JSON.stringify(speedVocabMeaning(w)))
        }
      }
      for (const lesson of lessonsOf(kanji)) {
        const pool = speedPool(kanji, lesson, order('kanji'))
        for (const it of speedKanji(pool, mulberry32(lesson), 40)) {
          const k = pool.find((x) => x.id === it.itemId)!
          const shown = it.options ? it.options[1 - it.answer] : it.answer === 1 ? it.claim : undefined
          if (!shown) continue
          const other = pool.find((o) => o.id !== k.id && JSON.stringify(kanjiMeaningOf(o)) === JSON.stringify(shown))
          expect(other && kanjiShareMeaning(k, other)).toBeFalsy()
        }
      }
    })
  }

  it('a short lesson is topped up with earlier lessons only', () => {
    const all = [1, 1, 2, 2, 3, 3, 4].map((lesson, i) => ({ id: `${i}`, lesson }))
    const pool = speedPool(all, 3, (n) => n)
    expect(pool.map((x) => x.lesson)).toEqual([3, 3, 2, 2, 1, 1])
    expect(pool.length).toBeLessThanOrEqual(SPEED_MIN_ITEMS)
  })
})

const speedVocabMeaning = (w: VocabItem) => meaningText(w)
const kanjiMeaningOf = (k: Kanji) => kanjiMeaning(k)

// ---------- sessions ----------

describe('kanji practice', () => {
  const { kanji, strokes } = files.N5
  const lesson = kanji.filter((k) => k.lesson === lessonsOf(kanji)[1])
  const vocab = new Map(files.N5.vocab.map((v) => [v.id, v]))
  const build = (off: string[], seed: number) =>
    buildKanjiPractice(lesson, kanji, vocab, { prefs: typePrefs(off, {}, true), strokes, parts, taught: kanji }, mulberry32(seed))

  it('adds tracing or building, and ends with memory pairs', () => {
    const kinds = new Set<string>()
    for (let s = 1; s <= 20; s++) {
      const qs = build([], s)
      qs.forEach((q) => kinds.add(q.kind))
      const games = qs.map((q, i) => (isGame(q) ? i : -1)).filter((i) => i >= 0)
      expect(games.every((i) => i === qs.length - 1)).toBe(true)
    }
    expect(kinds).toContain('write')
    expect(kinds).toContain('memory')
  })

  it('the switches turn each kind off', () => {
    for (let s = 1; s <= 20; s++) {
      const kinds = build(['write', 'parts', 'memory'], s).map((q) => q.kind)
      expect(kinds).not.toContain('write')
      expect(kinds).not.toContain('parts')
      expect(kinds).not.toContain('memory')
    }
  })
})

describe('missed kanji', () => {
  it('may be re-tested by building or tracing', () => {
    const { kanji, strokes } = files.N5
    const k = kanji.find((x) => parts[x.char])!
    const lookup = { vocab: new Map(), grammar: new Map(), vocabPool: () => [], other: () => undefined } as never
    const kinds = new Set<string>()
    for (let s = 1; s <= 20; s++)
      buildMistakesPractice([k.id], lookup, { kanji: () => ({ kanji: k, taught: kanji }), parts, strokes }, mulberry32(s)).forEach((q) => kinds.add(q.kind))
    expect([...kinds].sort()).toEqual(['parts', 'write'])
  })
})

// ---------- custom quiz ----------

describe('custom quiz', () => {
  it('kanji sources offer building and tracing, in Test mode too (graded at the end)', () => {
    expect(sourceTypes('kanji')).toEqual(expect.arrayContaining(['parts', 'write']))
    expect(typesForMode(['kanji', 'parts', 'write'], 'test')).toEqual(['kanji', 'parts', 'write'])
    expect(typesForMode(['kanji', 'parts', 'write'], 'practice')).toEqual(['kanji', 'parts', 'write'])
  })

  it('loads strokes for kanji sources and listed kanji', () => {
    const k = files.N4.kanji[0]
    const levels = new Map([
      ['N5', files.N5],
      ['N4', files.N4],
    ] as const)
    expect(kanjiLessonsNeeded({ sources: ['kanji:N5:2', 'vocab:N5:1'], lists: { mistakes: [k.id] } }, levels)).toEqual([
      { level: 'N5', lesson: 2 },
      { level: 'N4', lesson: k.lesson },
    ])
  })
})

// ---------- best scores ----------

describe('speed best scores', () => {
  it('keeps the best score of each lesson', () => {
    const s = useProgress.getState()
    s.recordSpeed('N5:vocab:1', 12)
    s.recordSpeed('N5:vocab:1', 15)
    s.recordSpeed('N5:vocab:1', 8)
    s.recordSpeed('N5:kanji:1', 3)
    expect(useProgress.getState().speed).toMatchObject({ 'N5:vocab:1': 15, 'N5:kanji:1': 3 })
  })

  it('go through an export, and an export without them still loads', () => {
    const file = buildExport({ ...useProgress.getState(), speed: { 'N4:kanji:2': 21 } }, DEFAULT_SETTINGS)
    expect(parseExport(JSON.stringify(file))!.progress.speed).toEqual({ 'N4:kanji:2': 21 })
    const old = JSON.parse(JSON.stringify(file))
    delete old.progress.speed
    expect(parseExport(JSON.stringify(old))!.progress.speed).toEqual({})
  })
})
