/**
 * Words with more than one reading. A right answer was marked wrong: a kanji lesson showed 後 without its meaning and took
 * only あと. And 〜沿い was taught as そい, beside its own example 川沿い（かわぞい）.
 */
import { describe, expect, it } from 'vitest'
import { exampleReadingProblem } from '../scripts/lib/exampleReading.ts'
import type { Kanji, Level, VocabItem } from '../src/data/schema.ts'
import { LEVELS } from '../src/data/schema.ts'
import { hasKanji } from '../src/lib/furigana.ts'
import { kanjiTypedReadingQuestion } from '../src/lib/kanjiDrill.ts'
import { kanjiCandidates } from '../src/lib/kanjiPractice.ts'
import { meaningText } from '../src/lib/meaning.ts'
import { checkTyped, isOtherReading } from '../src/lib/practiceGen.ts'
import { canTypeReading, vocabTypeQuestion } from '../src/lib/questions.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { gradeAnswer } from '../src/lib/testAnswers.ts'
import type { TypeQuestion } from '../src/lib/types.ts'
import { levelFiles } from './helpers.ts'

const words = LEVELS.flatMap((l) => levelFiles(l).vocab)
const byId = new Map(words.map((v) => [v.id, v]))
const bare = (s: string) => s.replace(/〜/g, '')
const typed = words.filter(canTypeReading)
const several = typed.filter((v) => v.readings || v.also || v.others || v.homographs)
const verdict = (v: VocabItem, input: string) => {
  const q = vocabTypeQuestion(v)
  return checkTyped(q, input) ? 'right' : isOtherReading(q, input) ? 'again' : 'wrong'
}

describe('every word with more than one reading', () => {
  it('there are many', () => expect(several.length).toBeGreaterThan(600))

  it('a reading that fits the meaning is right, one of another word is no mistake, and nothing is both', () => {
    for (const v of several) {
      for (const r of [v.reading, ...(v.readings ?? []), ...(v.also ?? [])]) expect(verdict(v, r), `${v.id} ${v.word} ${r}`).toBe('right')
      for (const r of v.others ?? []) expect(verdict(v, r), `${v.id} ${v.word} ${r}`).toBe('again')
    }
  })

  it('the reading of another word of the site with the same characters is never just wrong', () => {
    const same = new Map<string, VocabItem[]>()
    for (const v of typed) same.set(bare(v.word), [...(same.get(bare(v.word)) ?? []), v])
    let pairs = 0
    for (const list of same.values())
      for (const v of list) for (const o of list) if (bare(o.reading) !== bare(v.reading)) {
        pairs++
        expect(verdict(v, o.reading), `${v.word}: ${o.reading} for ${v.reading} (${v.id})`).not.toBe('wrong')
      }
    expect(pairs).toBeGreaterThan(200)
  })

  it('a reading that is none stays wrong', () => {
    for (const v of several) expect(verdict(v, `${v.reading}ぬ`), v.word).toBe('wrong')
  })

  it('its meaning is always shown, and is not the same as that of the other word', () => {
    for (const v of typed) expect(vocabTypeQuestion(v).meaning, v.word).toEqual(meaningText(v))
    const same = new Map<string, VocabItem[]>()
    for (const v of several) same.set(bare(v.word), [...(same.get(bare(v.word)) ?? []), v])
    for (const list of same.values())
      for (const v of list) for (const o of list) if (v !== o && verdict(v, o.reading) !== 'right') {
        // (〜道 and 道 are the same in English: the 〜 is shown.)
        expect(v.word + meaningText(v).zhHant, `${v.id} ${o.id}`).not.toBe(o.word + meaningText(o).zhHant)
        expect(v.word + meaningText(v).en, `${v.id} ${o.id}`).not.toBe(o.word + meaningText(o).en)
      }
  })

  it('in a test, without a second try, the other word is wrong and the right readings are right', () => {
    const v = byId.get('n5-v-0027')!
    expect(gradeAnswer(vocabTypeQuestion(v), 'あと')).toBe(true)
    expect(gradeAnswer(vocabTypeQuestion(v), 'ご')).toBe(false)
    for (const x of several) for (const r of x.also ?? []) expect(gradeAnswer(vocabTypeQuestion(x), r), x.word).toBe(true)
  })

})

describe('kanji lessons', () => {
  const lessonsOf = (l: Level) => {
    const { kanji } = levelFiles(l)
    return [...new Set(kanji.map((k) => k.lesson))].map((n) => kanji.filter((k) => k.lesson === n))
  }

  it('a word to type has its meaning and its other readings there too', () => {
    let seen = 0
    for (const l of LEVELS)
      for (const lesson of lessonsOf(l)) {
        const opts = { reader: 'other', prefs: {}, extra: { words: [], sentences: [] } } as unknown as Parameters<typeof kanjiCandidates>[2]
        for (const { q } of kanjiCandidates(lesson, byId, opts, mulberry32(1))) {
          if (q.kind !== 'type' || q.variant) continue
          seen++
          const v = byId.get(/n\d-v-\d+/.exec(q.key!)![0])!
          expect(q.meaning, v.word).toEqual(meaningText(v))
          expect(q.others, v.word).toEqual(v.others)
          for (const r of [...(v.readings ?? []), ...(v.also ?? [])]) expect(checkTyped(q, r), `${v.word} ${r}`).toBe(true)
        }
      }
    expect(seen).toBeGreaterThan(3000)
  })

  it('a kanji alone takes every reading it has as a word', () => {
    const kanji = LEVELS.flatMap((l) => levelFiles(l).kanji) as Kanji[]
    const right = (char: string, r: string) => checkTyped(kanjiTypedReadingQuestion(kanji.find((k) => k.char === char)!) as TypeQuestion, r)
    for (const [c, r] of [['間', 'ま'], ['生', 'なま'], ['後', 'のち'], ['上', 'かみ'], ['家', 'け']]) expect(right(c, r), `${c} ${r}`).toBe(true)
    expect(right('後', 'まえ')).toBe(false)
    const chars = new Set(kanji.map((k) => k.char))
    for (const v of words) if (chars.has(bare(v.word)) && hasKanji(v.word)) expect(right(bare(v.word), v.reading), `${v.word} ${v.reading}`).toBe(true)
  })
})

describe('parts of words', () => {
  const word = (id: string) => byId.get(id)!
  it('are taught as they are said', () => {
    expect([word('n2-v-0065').word, word('n2-v-0065').reading]).toEqual(['〜沿い', 'ぞい'])
    expect([word('n2-v-0099').word, word('n2-v-0099').reading]).toEqual(['〜っぽい', 'っぽい'])
    const goro = word('n5-v-0267')
    expect([goro.word, goro.reading, goro.alt, goro.readings]).toEqual(['〜ごろ', 'ごろ', ['〜ころ'], ['ころ']])
    expect(verdict(word('n2-v-0065'), 'ぞい')).toBe('right')
  })

  it('every word is read in its own example as it is taught, or its card shows the change', () => {
    for (const v of words) expect(exampleReadingProblem(v), v.word).toBeUndefined()
    // And the check finds the old mistakes.
    expect(exampleReadingProblem({ ...word('n2-v-0065'), reading: 'そい' })).toContain('ぞい')
    expect(exampleReadingProblem({ ...word('n2-v-0099'), word: '〜ぽい', reading: 'ぽい' })).toContain('っぽ')
    expect(exampleReadingProblem({ ...word('n5-v-0267'), word: '〜ころ', reading: 'ころ', readings: undefined, after: undefined })).toContain('ごろ')
    expect(exampleReadingProblem({ ...word('n2-v-0098'), after: undefined })).toContain('ぽ')
  })
})
