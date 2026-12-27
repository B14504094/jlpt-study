import { describe, expect, it } from 'vitest'
import { tenProblems } from '../scripts/lib/checks.ts'
import { kanjiTypedReadingQuestion } from '../src/lib/kanjiDrill.ts'
import { checkTyped, dictationSentenceQuestion } from '../src/lib/practiceGen.ts'
import { looseTens, otherTens } from '../src/lib/ten.ts'

// 三十ページ is さんじゅっページ. (That no text of the site has さんじゅうページ is checked by `npm run validate`.)
describe('十 before a counter', () => {
  it('read じゅう is found: in two groups, in one, before kana and as the reading of a word', () => {
    for (const s of ['{三十|さんじゅう}ページ', '{二十|にじゅう}キログラム', '{三十|さんじゅう}パーセント', '{十|じゅう}センチ', '{十|じゅう}{回|かい}', '{十個|じゅうこ}', '{二十階|にじゅうかい}', '{四十歳|よんじゅうさい}', '{十冊|じゅうさつ}', '{三十分|さんじゅうふん}', '{三十|さんじゅう}{分|ぷん}', '{二十本|にじゅうほん}', '{十杯|じゅうはい}', '{十|じゅう}{匹|ひき}'])
      expect(looseTens(s), s).toHaveLength(1)
    expect(tenProblems([{ id: 'x-1', example: { furigana: '{三十|さんじゅう}ページ{読|よ}む' } }])[0]).toMatch(/^x-1: .*さんじゅうページよむ/)
    expect(tenProblems({ id: 'x-2', word: '十回', reading: 'じゅうかい' })).toHaveLength(1)
  })
  it('じゅっ, じっ, 十分 (enough), はたち and other words are fine', () => {
    for (const s of ['{三十|さんじゅっ}ページ', '{十個以上|じっこいじょう}', '{十分|じゅうぶん}', '{不十分|ふじゅうぶん}', '{十|じゅう}{分|ぶん}な', '{二十歳|はたち}', '{十人|じゅうにん}', '{十五分|じゅうごふん}', '{三十|さんじゅう}と', '{十|じゅう}の{本|ほん}', '三十ページ']) expect(looseTens(s), s).toEqual([])
    expect(tenProblems({ id: 'x-3', word: '十分', reading: 'じゅうぶん' })).toEqual([])
  })

  const dictation = (markup: string) => dictationSentenceQuestion({ markup, translation: { en: 'x', zhHant: 'x' }, pointId: 'n5-g-001', key: 'k' })!
  it('typed with じゅう, じゅっ or じっ it is right', () => {
    const q = dictation('{本|ほん}を{三十|さんじゅっ}ページ{読|よ}む。')
    for (const typed of ['ほんをさんじゅっぺーじよむ', 'ほんをさんじゅうぺーじよむ', 'ほんをさんじっぺーじよむ', 'ほんおさんじゅうページよむ', '本を三十ページ読む']) expect(checkTyped(q, typed), typed).toBe(true)
    for (const typed of ['ほんをさんじゅぺーじよむ', 'ほんをにじゅうぺーじよむ', 'ほんをさんぺーじよむ', '']) expect(checkTyped(q, typed), typed).toBe(false)
    const minutes = dictation('{三十分|さんじゅっぷん}{待|ま}つ。')
    for (const typed of ['さんじゅっぷんまつ', 'さんじゅうぷんまつ', 'さんじゅうふんまつ', 'さんじっぷんまつ']) expect(checkTyped(minutes, typed), typed).toBe(true)
    // Two numbers, each its own way; and a question that was saved before the readings were corrected.
    const two = dictation('{十回|じゅっかい}、{十分|じゅっぷん}{待|ま}つ。')
    for (const typed of ['じっかいじゅうぷんまつ', 'じゅうかいじっぷんまつ', 'じゅっかいじゅっぷんまつ']) expect(checkTyped(two, typed), typed).toBe(true)
    expect(checkTyped(dictation('{三十|さんじゅう}ページ{読|よ}む。'), 'さんじゅっぺーじよむ')).toBe(true)
  })
  it('nothing else becomes right', () => {
    expect(otherTens('{十分|じゅうぶん}に{寝|ね}る。')).toEqual([])
    expect(otherTens('{重機|じゅうき}')).toEqual([])
    expect(checkTyped(dictation('{十分|じゅうぶん}に{寝|ね}る。'), 'じゅっぷんにねる')).toBe(false)
    expect(checkTyped(dictation('{二十歳|はたち}になる。'), 'にじゅっさいになる')).toBe(false)
  })
  it('the kanji 十 may be read ジュウ, ジュッ, ジッ or とお', () => {
    const q = kanjiTypedReadingQuestion({ id: 'n5-k-010', char: '十', on: ['ジュウ', 'ジュッ'], kun: ['とお'] })!
    for (const typed of ['じゅう', 'じゅっ', 'じっ', 'とお']) expect(checkTyped(q, typed), typed).toBe(true)
    expect(checkTyped(q, 'じ')).toBe(false)
  })
})
