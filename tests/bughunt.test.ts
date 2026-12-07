import { describe, expect, it } from 'vitest'
import { checkReading, normalizeKana, romaji } from '../src/lib/kana.ts'
import { buildSearchIndex, search } from '../src/lib/search.ts'
import { n5 } from './helpers.ts'
import { review } from '../src/lib/srs.ts'
import { scoreCheckpoint, scorePlacement } from '../src/lib/checkpoint.ts'
import type { ChoiceQuestion } from '../src/lib/types.ts'

// Regression tests for the bugs found by the December 2026 bug hunt (BUGS.md).

describe('typed answers (BUGS.md B-04, B-05)', () => {
  it('checks a long or repetitive answer at once instead of freezing the page', () => {
    const start = performance.now()
    expect(checkReading('おー'.repeat(40), 'えええ')).toBe(false)
    expect(checkReading('えー'.repeat(200), 'えー'.repeat(200))).toBe(true)
    expect(checkReading('あ'.repeat(20000), 'あ')).toBe(false)
    expect(performance.now() - start).toBeLessThan(500)
  })

  it('still accepts a long vowel typed out', () => {
    expect(checkReading('ろうまじ', 'ローマじ')).toBe(true)
    expect(checkReading('roomaji', 'ローマじ')).toBe(true)
    expect(checkReading('せいる', 'セール')).toBe(true)
    expect(checkReading('せえる', 'セール')).toBe(true)
    expect(checkReading('せうる', 'セール')).toBe(false)
  })

  it('does not accept the kana of a different word for a reading with ん before a vowel', () => {
    expect(checkReading('きねん', 'きんえん')).toBe(false) // 記念 for 禁煙
    expect(checkReading('たに', 'たんい')).toBe(false) // 谷 for 単位
    expect(checkReading('あに', 'あんい')).toBe(false) // 兄 for 安易
    expect(checkReading('ふあん', 'ファン')).toBe(false) // 不安 for ファン
    expect(checkReading("kin'en", 'きんえん')).toBe(true)
    expect(checkReading('きんえん', 'きんえん')).toBe(true)
  })
})

describe('odd input (BUGS.md B-10, B-12)', () => {
  it('treats an answer of only zero-width characters as blank', () => {
    expect(normalizeKana('​‍﻿')).toBe('')
    expect(normalizeKana('た​べる')).toBe('たべる')
  })

  it('searches 10 000 typed letters without overflowing the stack', () => {
    const index = buildSearchIndex(n5.vocab, n5.grammar)
    expect(() => search(index, 'a'.repeat(10000))).not.toThrow()
    expect(() => search(index, 'the quick brown fox '.repeat(7000))).not.toThrow()
  })
})

describe('romaji of loanwords with small kana (BUGS.md B-06)', () => {
  it('writes ファ, フィ, フォ, ティ, ディ, ウェ as one sound', () => {
    expect(romaji('ファン')).toBe('fan')
    expect(romaji('フォーク')).toBe('fooku')
    expect(romaji('パーティー')).toBe('paatii')
    expect(romaji('フィルム')).toBe('firumu')
    expect(romaji('ファックス')).toBe('fakkusu')
    expect(romaji('ソファー')).toBe('sofaa')
    expect(romaji('ビルディング')).toBe('birudingu')
    expect(romaji('メディア')).toBe('media')
    expect(romaji('ティッシュペーパー')).toBe('tisshupeepaa')
    expect(romaji('ロープウェイ')).toBe('roopuwei')
    expect(romaji('ユニフォーム')).toBe('yunifoomu')
    expect(romaji('ヴァイオリン')).toBe('vaiorin')
  })

  it('leaves everything else as before', () => {
    expect(romaji('ふあん')).toBe('fuan')
    expect(romaji('きんえん')).toBe("kin'en")
    expect(romaji('チェック')).toBe('chekku')
    expect(romaji('がっこう')).toBe('gakkou')
    expect(romaji('〜えん')).toBe('en')
  })
})

describe('scores (BUGS.md B-07)', () => {
  const qs = (n: number): ChoiceQuestion[] =>
    Array.from({ length: n }, (_, i) => ({ qid: `q${i}`, kind: 'mc', prompt: 'p', options: ['a', 'b'], answer: 0, itemIds: [`i${i}`], level: 'N5', section: 'vocab' }) as unknown as ChoiceQuestion)
  it('29 of 50 is 58 %, not 57 %', () => {
    const answers = Array.from({ length: 50 }, (_, i) => (i < 29 ? 0 : 1))
    expect(scoreCheckpoint(qs(50), answers).percent).toBe(58)
    expect(scorePlacement(qs(50), answers).levels[0].percent).toBe(58)
  })
})

describe('SRS with a hand-edited ease (BUGS.md B-08)', () => {
  it('never produces Infinity or NaN', () => {
    for (const grade of [0, 3, 4, 5] as const) {
      const c = review({ ef: 1e308, iv: 6, reps: 2, due: 100, lapses: 0 }, grade, 100)
      expect(Number.isFinite(c.ef)).toBe(true)
      expect(Number.isFinite(c.iv)).toBe(true)
      expect(Number.isFinite(c.due)).toBe(true)
      expect(c.due).toBeGreaterThanOrEqual(100)
    }
  })
})
