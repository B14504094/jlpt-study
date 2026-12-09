/** The mixed practice question types: answer checks, the ambiguity guards, mixing, weights and switches. */
import { describe, expect, it } from 'vitest'
import type { GrammarFill, GrammarPoint, VocabItem } from '../src/data/schema.ts'
import { buildExport, parseExport } from '../src/lib/backup.ts'
import { drillable } from '../src/lib/conjDrill.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import {
  acceptedOrders,
  buildQuestion,
  checkDigits,
  checkHeard,
  closeMeaning,
  dictationWordQuestion,
  hearables,
  lastVerb,
  lessonCtx,
  levelCtx,
  mayAlsoFit,
  minimalDifference,
  minimalPairs,
  oddQuestion,
  oddReason,
  spotQuestion,
  synonymQuestion,
  transformQuestion,
  typedClozeQuestion,
  type BankSentence,
  type Hearable,
} from '../src/lib/practiceGen.ts'
import { genEnv } from '../src/lib/practiceSession.ts'
import { longRuns, mixTypes, pickType, practiceType, typeWeights, type PracticeType } from '../src/lib/practiceTypes.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import type { Question } from '../src/lib/types.ts'
import { DEFAULT_SETTINGS, mergeSaved } from '../src/store/settings.ts'
import { EMPTY_PROGRESS } from '../src/store/progress.ts'
import { levelFiles } from './helpers.ts'

const N5 = levelFiles('N5')
const word = (w: string) => N5.vocab.find((v) => v.word === w)!
const verbs = (...ws: string[]) => ws.map((w) => ({ v: word(w), c: drillable(word(w))! }))
const point = (id: string): GrammarPoint => N5.grammar.find((p) => p.id === id) ?? N5.grammar[0]
const sentence = (markup: string, en = 'x'): BankSentence => ({ markup, translation: { en, zhHant: en }, pointId: N5.grammar[0].id, key: markup })
const fill = (furigana: string, options: string[], answer: number, kind: GrammarFill['kind']): GrammarFill => ({ kind, ja: stripFurigana(furigana), furigana, options, answer, en: 'x', zhHant: 'x' })

describe('answer checks', () => {
  it('dictation: a particle may be written as it sounds, but nothing else', () => {
    expect(checkHeard('わたしわがくせいです', 'わたしはがくせいです')).toBe(true)
    expect(checkHeard('がっこうえいきます', 'がっこうへいきます')).toBe(true)
    expect(checkHeard('watashi ha', 'わたしは')).toBe(true)
    // Only one way round: は typed for a わ that is heard is wrong.
    expect(checkHeard('はたし', 'わたし')).toBe(false)
    expect(checkHeard('わたしわ', 'わたしが')).toBe(false)
    // Punctuation and katakana for hiragana do not matter.
    expect(checkHeard('ワタシハ、ガクセイデス', 'わたしは、がくせいです。')).toBe(true)
  })

  it('numbers: digit groups, however they are separated', () => {
    expect(checkDigits('3:15', [3, 15])).toBe(true)
    expect(checkDigits('3時15分', [3, 15])).toBe(true)
    expect(checkDigits('３　１５', [3, 15])).toBe(true)
    expect(checkDigits('1,500', [1500])).toBe(true)
    expect(checkDigits('15:3', [3, 15])).toBe(false)
    expect(checkDigits('3', [3, 15])).toBe(false)
    expect(checkDigits('1500円', [150])).toBe(false)
  })
})

describe('sentence building', () => {
  it('accepts phrases marked by a case particle in either order, and nothing else', () => {
    const orders = acceptedOrders(['学校で', '友達に', '会いました'])
    expect(orders).toHaveLength(2)
    expect(orders).toContainEqual([1, 0, 2])
    // A clause ending that only looks like a particle (ので) does not move; the verb never does.
    expect(acceptedOrders(['雨なので', '家で', '休みます'])).toHaveLength(1)
    expect(acceptedOrders(['本を', '読み', 'ます'])).toHaveLength(1)
  })

  it('keeps the start and end of the sentence in place and asks for the four pieces', () => {
    const p = N5.grammar.find((x) => x.order.length)!
    const q = buildQuestion(p, p.order[0], mulberry32(3))!
    expect(q.start).toBe(p.order[0].prefix)
    expect(q.end).toBe(p.order[0].suffix)
    expect([...q.tiles].sort()).toEqual([...p.order[0].pieces].sort())
  })
})

describe('error spotting', () => {
  it('never asks to find は, も or a particle that can stand in for the right one', () => {
    expect(mayAlsoFit('が', 'は', 'particle')).toBe(true)
    expect(mayAlsoFit('を', 'も', 'particle')).toBe(true)
    expect(mayAlsoFit('に', 'へ', 'particle')).toBe(true)
    expect(mayAlsoFit('が', 'を', 'particle')).toBe(true)
    expect(mayAlsoFit('に', 'を', 'particle')).toBe(false)
    expect(mayAlsoFit('食べて', '食べた', 'form')).toBe(false)
    // Regression: 中国語（は）話せます is a correct sentence, so は is not the mistake to find.
    const f = fill('{田中|たなか}さんは{中国語|ちゅうごくご}（　）{話|はな}せます。', ['が', 'は', 'を', 'や'], 0, 'particle')
    for (let seed = 1; seed <= 30; seed++) {
      const q = spotQuestion(point(N5.grammar[0].id), f, mulberry32(seed))!
      expect(stripFurigana(q.parts[q.answer])).toMatch(/^や/)
    }
  })

  it('joins punctuation and a lone opening bracket to a word', () => {
    const f = fill('「これはあなたの{本|ほん}ですか。」「（　）、そうです。」', ['はい', 'だれ', 'どれ', 'いいえ'], 0, 'form')
    for (let seed = 1; seed <= 20; seed++) {
      const q = spotQuestion(N5.grammar[0], f, mulberry32(seed))!
      for (const part of q.parts) expect(part).not.toMatch(/^[「、。」]+$/)
      expect(stripFurigana(q.parts.map((x, i) => (i === q.answer ? q.fix : x)).join(''))).toBe('「これはあなたの本ですか。」「はい、そうです。」')
    }
  })
})

describe('typed cloze', () => {
  it('needs the word to change, and is not a phrase with a particle in it', () => {
    const f = fill('{学校|がっこう}で（　）。', ['{本|ほん}を{読|よ}みます', '{本|ほん}が{読|よ}みます', '{本|ほん}に{読|よ}みます', '{本|ほん}で{読|よ}みます'], 0, 'form')
    expect(typedClozeQuestion(N5.grammar[0], f, '{読|よ}む')).toBeUndefined()
    const g = fill('{毎日|まいにち}{本|ほん}を（　）。', ['{読|よ}みます', '{読|よ}むます', '{読|よ}みです', '{読|よ}んます'], 0, 'form')
    expect(typedClozeQuestion(N5.grammar[0], g, undefined)).toBeUndefined()
    const q = typedClozeQuestion(N5.grammar[0], g, '{読|よ}む')!
    expect(q.pattern).toBe(N5.grammar[0].pattern)
    expect(q.reading).toBe('よみます')
  })
})

describe('sentence transformation', () => {
  it('finds the verb that ends the sentence, not one hidden in its kana (regression: 来ます in 行きます)', () => {
    const found = lastVerb('{明日|あした}、{駅|えき}へ{行|い}きます。', verbs('来る', '行く'))!
    expect(found.v.word).toBe('行く')
    expect(found.from).toBe('masu')
    // With 行く not taught, the sentence has no verb to rewrite (not 来る).
    expect(lastVerb('{明日|あした}、{駅|えき}へ{行|い}きます。', verbs('来る'))).toBeUndefined()
    // A verb in kana after a kana ending is still found: 見ている → いる.
    expect(lastVerb('テレビを{見|み}ている。', verbs('いる'))?.v.word).toBe('いる')
  })

  it('does not put a sentence about tomorrow in the past (regression)', () => {
    const ctx = levelCtx(N5)
    for (let seed = 1; seed <= 40; seed++) {
      const q = transformQuestion(sentence('{明日|あした}、うちで{晩|ばん}ご{飯|はん}を{食|た}べます。'), ctx, verbs('食べる'), mulberry32(seed))
      expect(q?.reading).not.toMatch(/ました$/)
    }
    // A sentence about yesterday is left alone.
    expect(transformQuestion(sentence('{昨日|きのう}、{本|ほん}を{読|よ}みます。'), ctx, verbs('読む'), mulberry32(1))).toBeUndefined()
  })

  it('only asks for forms taught by the step', () => {
    // Before the ます-form lesson nothing can be rewritten.
    const early = { level: 'N5' as const, data: N5, pos: 0 }
    expect(transformQuestion(sentence('{毎日|まいにち}{本|ほん}を{読|よ}みます。'), early, verbs('読む'), mulberry32(1))).toBeUndefined()
  })
})

describe('odd one out', () => {
  const v = (w: string, tags: string[], pos: string[], id = w): VocabItem =>
    ({ ...N5.vocab[0], id, word: w, reading: w, tags, pos, meanings: { en: [`m-${w}`], zhHant: [`z-${w}`] } }) as VocabItem

  it('is rejected when another trait sets a different word apart, either 3–1 or 1–3 (regression)', () => {
    // Three foods and a verb, but the verb is not the odd one asked: the foods' trait names 走る, so ask 走る.
    const set = [v('肉', ['food'], ['n']), v('魚', ['food'], ['n']), v('パン', ['food'], ['n']), v('走る', ['basic'], ['v5'])]
    expect(oddReason(set, 3)).toBeDefined()
    // 遅れる is the only verb among nouns, so asking for 世界 (not "time") has two answers.
    const mixed = [v('遅れる', ['time'], ['v1']), v('毎回', ['time'], ['n']), v('時間', ['time'], ['n']), v('世界', ['places'], ['n'])]
    expect(oddReason(mixed, 3)).toBeUndefined()
    // 魚 is the only animal: "not food" (本) and "the animal" (魚) are both answers.
    const animal = [v('肉', ['food'], ['n']), v('魚', ['food', 'animals'], ['n']), v('パン', ['food'], ['n']), v('本', ['school'], ['n'])]
    expect(oddReason(animal, 3)).toBeUndefined()
    expect(oddReason([animal[0], { ...animal[1], tags: ['food'] }, animal[2], animal[3]], 3)).toBeDefined()
  })

  it('leaves out words with two entries (the learner sees only the word)', () => {
    const pool = [v('空', ['nature'], ['n'], 'a'), v('空', ['basic'], ['n'], 'b'), ...N5.vocab]
    expect(oddQuestion(pool[0], pool, mulberry32(1))).toBeUndefined()
    for (let seed = 1; seed <= 30; seed++) {
      const q = oddQuestion(word('父'), pool, mulberry32(seed))
      if (q) expect(q.options.map((o) => (o.t === 'ja' ? stripFurigana(o.furi) : ''))).not.toContain('空')
    }
  })
})

describe('closest meaning', () => {
  it('needs the main meaning shared in both languages (regression: そこ / あそこ, 千 / 一)', () => {
    expect(closeMeaning(word('お父さん'), word('父'))).toBeDefined()
    // そこ and あそこ share "there" in the glosses, but ko-so-a-do words point at different places: never asked.
    expect(synonymQuestion(word('そこ'), N5.vocab, mulberry32(1))).toBeUndefined()
    expect(closeMeaning(word('千'), word('一'))).toBeUndefined()
    expect(synonymQuestion(word('千'), N5.vocab, mulberry32(1))).toBeUndefined()
    const q = synonymQuestion(word('お父さん'), N5.vocab, mulberry32(2))!
    expect(q.explain!.en).toContain('father')
  })
})

describe('words by ear', () => {
  it('dictation needs at least two kana', () => {
    expect(dictationWordQuestion(word('二'))).toBeUndefined()
    expect(dictationWordQuestion(word('友達'))?.audio).toBe('ともだち')
  })

  it('finds the sounds beginners mix up', () => {
    expect(minimalDifference('きて', 'きって')).toBe('double')
    expect(minimalDifference('おばさん', 'おばあさん')).toBe('long')
    expect(minimalDifference('びょういん', 'びよういん')).toBe('small')
    expect(minimalDifference('ため', 'だめ')).toBe('voiced')
    expect(minimalDifference('はし', 'はし')).toBeUndefined()
    expect(minimalDifference('はし', 'あし')).toBeUndefined()
  })

  it('the fast pair search finds the same pairs as comparing every two words', () => {
    const words = hearables(levelCtx(N5))
    const byReading = new Map<string, Hearable>()
    for (const w of words) if (!byReading.has(w.reading)) byReading.set(w.reading, w)
    const rs = [...byReading.keys()]
    const slow = new Set<string>()
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) if (minimalDifference(rs[i], rs[j])) slow.add([rs[i], rs[j]].sort().join('|'))
    const fast = new Set(minimalPairs(words).map(([a, b]) => [a.reading, b.reading].sort().join('|')))
    expect(fast).toEqual(slow)
    expect(fast.size).toBeGreaterThan(5)
  })
})

describe('mixing', () => {
  const q = (kind: PracticeType, i: number): Question =>
    kind === 'match'
      ? { kind: 'match', qid: `m${i}`, itemIds: ['x'], pairs: [], seconds: 60 }
      : kind === 'flash'
        ? { kind: 'flash', qid: `f${i}`, itemIds: ['x'] }
        : kind === 'build'
          ? { kind: 'build', qid: `b${i}`, itemIds: ['x'], start: '', tiles: [], orders: [[]], end: '', translation: { en: '', zhHant: '' } }
          : { kind: 'mc', qid: `q${i}`, variant: 'ja2m', itemIds: ['x'], options: [], answer: 0 }

  it('never puts more than two of a kind in a row when the kinds allow it, and keeps matching last', () => {
    const qs = [...Array.from({ length: 6 }, (_, i) => q('meaning', i)), ...Array.from({ length: 3 }, (_, i) => q('flash', i)), q('build', 1), q('match', 1)]
    for (let seed = 1; seed <= 50; seed++) {
      const mixed = mixTypes(qs, mulberry32(seed))
      expect(longRuns(mixed)).toBe(0)
      expect(mixed[mixed.length - 1].kind).toBe('match')
      expect(mixed).toHaveLength(qs.length)
    }
    expect(practiceType(q('build', 1))).toBe('build')
  })

  it('weights the kinds the mistakes were made in, up to three times', () => {
    const w = typeWeights({ a: { t: 'spot' }, b: { t: 'spot' }, c: { t: 'build' }, d: {} })
    expect(w.spot).toBeCloseTo(1 + 2 * (2 / 3))
    expect(w.build).toBeCloseTo(1 + 2 * (1 / 3))
    expect(w.meaning).toBeUndefined()
    let spot = 0
    const rng = mulberry32(5)
    for (let i = 0; i < 2000; i++) if (pickType(['spot', 'fill'] as PracticeType[], new Map(), { weights: { spot: 3 } }, rng) === 'spot') spot++
    expect(spot / 2000).toBeGreaterThan(0.7)
    expect(pickType(['spot'] as PracticeType[], new Map(), { off: new Set(['spot'] as PracticeType[]) }, rng)).toBeUndefined()
  })
})

describe('saved data', () => {
  it('keeps the kind of each mistake and the switched-off kinds through an export', () => {
    const progress = { ...EMPTY_PROGRESS, mistakes: { 'n5-v-0001': { n: 1, at: 1, t: 'spot' } } }
    const file = buildExport(progress, { ...DEFAULT_SETTINGS, offTypes: ['build', 'numbers'] })
    const back = parseExport(JSON.stringify(file))!
    expect(back.progress.mistakes['n5-v-0001'].t).toBe('spot')
    expect(back.settings?.offTypes).toEqual(['build', 'numbers'])
  })

  it('settings saved before the switches existed load with every kind on', () => {
    expect(mergeSaved({ lang: 'en' }, DEFAULT_SETTINGS).offTypes).toEqual([])
    expect(mergeSaved({ lang: 'en', offTypes: ['spot', 3] }, DEFAULT_SETTINGS).offTypes).toEqual(['spot'])
  })

  it('the step context sees only what is taught', () => {
    const ctx = lessonCtx(N5, 'vocab', 3)
    const env = genEnv(ctx)
    expect(new Set(env.words.map((v) => v.lesson))).toEqual(new Set([37, 1, 2, 3]))
    expect(genEnv(levelCtx(N5)).words).toHaveLength(N5.vocab.length)
  })
})
