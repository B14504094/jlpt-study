import { describe, expect, it } from 'vitest'
import { furiganaProblems, hasKanji, parseFurigana, readingOf, stripFurigana, wordFurigana } from '../src/lib/furigana.ts'
import { checkReading, normalizeKana, romaji } from '../src/lib/kana.ts'

describe('kana answer checking', () => {
  it('accepts hiragana', () => {
    expect(checkReading('たべる', 'たべる')).toBe(true)
  })

  it('accepts romaji, converted automatically', () => {
    expect(checkReading('taberu', 'たべる')).toBe(true)
    expect(checkReading('gakkou', 'がっこう')).toBe(true)
    expect(checkReading('kyou', 'きょう')).toBe(true)
    expect(checkReading("kin'en", 'きんえん')).toBe(true)
    expect(checkReading('shinbun', 'しんぶん')).toBe(true)
  })

  it('accepts katakana for a hiragana reading and the other way round', () => {
    expect(checkReading('タベル', 'たべる')).toBe(true)
    expect(checkReading('てれび', 'テレビ')).toBe(true)
    expect(checkReading('こーひー', 'コーヒー')).toBe(true)
  })

  it('ignores case, spaces, full-width letters and the affix marker', () => {
    expect(checkReading('  TaBeRu ', 'たべる')).toBe(true)
    expect(checkReading('ｔａｂｅｒｕ', 'たべる')).toBe(true)
    expect(checkReading('えん', '〜えん')).toBe(true)
  })

  it('accepts the word itself when typed with a Japanese keyboard', () => {
    expect(checkReading('食べる', 'たべる', ['食べる'])).toBe(true)
  })

  it('rejects wrong, partial and empty answers', () => {
    expect(checkReading('たべ', 'たべる')).toBe(false)
    expect(checkReading('nomu', 'たべる')).toBe(false)
    expect(checkReading('', 'たべる')).toBe(false)
    expect(checkReading('   ', 'たべる')).toBe(false)
  })

  it('tells long and short vowels and small っ apart', () => {
    expect(checkReading('gako', 'がっこう')).toBe(false)
    expect(checkReading('obasan', 'おばあさん')).toBe(false)
    expect(checkReading('kite', 'きって')).toBe(false)
  })

  it('normalises to hiragana', () => {
    expect(normalizeKana('Konnichiwa')).toBe('こんにちわ')
    expect(normalizeKana('カタカナ')).toBe('かたかな')
  })

  it('writes readings in romaji', () => {
    expect(romaji('たべる')).toBe('taberu')
    expect(romaji('〜えん')).toBe('en')
  })
})

describe('furigana markup', () => {
  const markup = '{私|わたし}は{毎日|まいにち}{学校|がっこう}へ{行|い}きます。'

  it('strips to the plain sentence and to its reading', () => {
    expect(stripFurigana(markup)).toBe('私は毎日学校へ行きます。')
    expect(readingOf(markup)).toBe('わたしはまいにちがっこうへいきます。')
  })

  it('parses ruby groups and plain runs', () => {
    expect(parseFurigana('{水|みず}を{飲|の}む')).toEqual([
      { base: '水', rt: 'みず' },
      { base: 'を' },
      { base: '飲', rt: 'の' },
      { base: 'む' },
    ])
  })

  it('reports kanji without a reading and text that does not match', () => {
    expect(furiganaProblems('水を飲む', '{水|みず}を{飲|の}む')).toEqual([])
    expect(furiganaProblems('水を飲む', '{水|みず}を飲む').length).toBeGreaterThan(0)
    expect(furiganaProblems('水を飲む', '{水|みず}を{飲|の}みます').length).toBeGreaterThan(0)
  })

  it('lets words in Latin letters show how they are read, but not kana', () => {
    expect(furiganaProblems('SNSに載せる', '{SNS|エスエヌエス}に{載|の}せる')).toEqual([])
    expect(furiganaProblems('ICカード', '{ICカード|アイシーカード}')).toEqual([])
    expect(furiganaProblems('カード', '{カード|かーど}').length).toBeGreaterThan(0)
  })

  it('builds word furigana around okurigana', () => {
    expect(wordFurigana('食べ物', 'たべもの')).toBe('{食|た}べ{物|もの}')
    expect(wordFurigana('学校', 'がっこう')).toBe('{学校|がっこう}')
    expect(wordFurigana('お茶', 'おちゃ')).toBe('お{茶|ちゃ}')
    expect(wordFurigana('テレビ', 'テレビ')).toBe('テレビ')
    expect(stripFurigana(wordFurigana('〜円', '〜えん'))).toBe('〜円')
  })

  it('detects kanji', () => {
    expect(hasKanji('食べる')).toBe(true)
    expect(hasKanji('たべる')).toBe(false)
    expect(hasKanji('テレビ')).toBe(false)
  })
})
