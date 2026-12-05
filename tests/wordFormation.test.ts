/** 語形成 (word formation): the draft generator, the content checks and the question. */
import { describe, expect, it } from 'vitest'
import type { WordFormation } from '../src/data/schema.ts'
import { wordFormationPrompt, wordFormationQuestion } from '../src/lib/checkpoint.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { wordFormationProblems } from '../scripts/lib/checks.ts'
import type { JmEntry } from '../scripts/lib/jmdict.ts'
import { formed, wrongAffixes } from '../scripts/make-word-formation.ts'

const entry = (kanji: string, kana: string, common = true): JmEntry => ({
  id: kanji,
  kanji: [{ common, text: kanji, tags: [] }],
  kana: [{ common, text: kana, tags: [], appliesToKanji: ['*'] }],
  sense: [{ partOfSpeech: ['n'], gloss: [{ text: kanji }] }],
})
const dict = (...entries: JmEntry[]) => new Map(entries.map((e) => [e.kanji[0].text, [e]]))

const NEGATIVE = [
  { affix: '不', readings: ['ふ', 'ぶ'], group: 'negative' },
  { affix: '無', readings: ['む', 'ぶ'], group: 'negative' },
  { affix: '未', readings: ['み'], group: 'negative', openWithVs: true },
  { affix: '非', readings: ['ひ'], group: 'negative' },
  { affix: '超', readings: ['ちょう'], group: 'degree', open: true },
  { affix: '最', readings: ['さい'], group: 'degree' },
  { affix: '副', readings: ['ふく'], group: 'rank' },
]

const item: WordFormation = {
  id: 'n2-wf-001',
  word: '無責任',
  reading: 'むせきにん',
  affix: '無',
  affixReading: 'む',
  position: 'prefix',
  stem: 'n3-v-0001',
  options: ['不', '無', '未', '非'],
  answer: 1,
  sentence: '{彼|かれ}の{無責任|むせきにん}な{発言|はつげん}に{驚|おどろ}いた。',
  translation: { en: 'I was shocked by his irresponsible remark.', zhHant: '他不負責任的發言讓我很驚訝。' },
  explain: { en: '無 means “without”.', zhHant: '「{無|む}」表示「沒有」。' },
}

describe('word formation drafts', () => {
  it('finds a common JMdict word that reads as affix + stem', () => {
    const d = dict(entry('無責任', 'むせきにん'), entry('国際化', 'こくさいか'), entry('不器用', 'ぶきよう'))
    expect(formed(d, 'prefix', NEGATIVE[1], { word: '責任', reading: 'せきにん' })).toMatchObject({ word: '無責任', affixReading: 'む' })
    expect(formed(d, 'prefix', NEGATIVE[0], { word: '器用', reading: 'きよう' })).toMatchObject({ word: '不器用', affixReading: 'ぶ' })
    expect(formed(d, 'suffix', { affix: '化', readings: ['か'], group: 'quality' }, { word: '国際', reading: 'こくさい' })?.reading).toBe('こくさいか')
    // Not a word, or only a rare spelling.
    expect(formed(d, 'prefix', NEGATIVE[0], { word: '責任', reading: 'せきにん' })).toBeUndefined()
    expect(formed(dict(entry('無責任', 'むせきにん', false)), 'prefix', NEGATIVE[1], { word: '責任', reading: 'せきにん' })).toBeUndefined()
  })

  it('picks wrong affixes that make no word, from the same group first', () => {
    const words = new Set(['無責任', '未成年'])
    const isWord = (w: string) => words.has(w)
    expect(wrongAffixes(isWord, NEGATIVE, 'prefix', NEGATIVE[1], '責任', false)?.slice().sort()).toEqual(['不', '未', '非'].sort())
    // 未 combines with any する noun, and 超 with almost anything: never wrong options there.
    const wrong = wrongAffixes(isWord, NEGATIVE, 'prefix', NEGATIVE[1], '計画', true)!
    expect(wrong).not.toContain('未')
    expect(wrong).not.toContain('超')
    expect(wrong.slice(0, 2).sort()).toEqual(['不', '非'])
    // Too few affixes left.
    expect(wrongAffixes(() => true, NEGATIVE, 'prefix', NEGATIVE[1], '責任', false)).toBeUndefined()
  })
})

describe('word formation items', () => {
  const words = new Map([['n3-v-0001', { word: '責任', reading: 'せきにん' }]])
  const known = new Set(['n3-v-0001'])

  it('accepts a well-formed item', () => {
    expect(wordFormationProblems([item], known, words, (w) => w === '無責任')).toEqual([])
  })

  it('catches a wrong split, a wrong answer, a missing word and a wrong option that is a word', () => {
    const bad = { ...item, word: '無責務', options: ['無', '不', '未', '非'], sentence: '{無責任|むせきにん}だ。' }
    const problems = wordFormationProblems([bad], known, words, (w) => w === '無責任' || w === '不責任')
    expect(problems.some((p) => p.includes('is not 無 (む) + 責任'))).toBe(true)
    expect(problems.some((p) => p.includes('answer option'))).toBe(true)
    expect(problems.some((p) => p.includes('exactly once'))).toBe(true)
    expect(wordFormationProblems([item], known, words, (w) => w === '無責任' || w === '非責任').some((p) => p.includes('非 also makes a word'))).toBe(true)
  })

  it('shows the sentence with the affix left out and the stem with furigana', () => {
    expect(wordFormationPrompt(item)).toBe('{彼|かれ}の（　）{責任|せきにん}な{発言|はつげん}に{驚|おどろ}いた。')
    const suffix: WordFormation = {
      ...item,
      word: '国際化',
      reading: 'こくさいか',
      affix: '化',
      affixReading: 'か',
      position: 'suffix',
      sentence: '{経済|けいざい}の{国際化|こくさいか}が{進|すす}む。',
    }
    expect(stripFurigana(wordFormationPrompt(suffix))).toBe('経済の国際（　）が進む。')
  })

  it('keeps the answer on the affix when the options are shuffled', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const q = wordFormationQuestion(item, mulberry32(seed))
      expect(q.options).toHaveLength(4)
      const shown = q.options[q.answer]
      expect(shown.t === 'ja' && shown.furi).toBe('無')
      expect(q.section).toBe('wordFormation')
      expect(q.itemIds).toEqual(['n3-v-0001'])
    }
  })
})
