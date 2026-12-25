// Before a reading Chrome (before 159) ends a line wherever it likes: the character before it is in a span that does not wrap.
import { createElement, type ComponentProps, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Ja, JaText, THE_BLANK } from '../src/components/Ja.tsx'

/** The text as it is drawn: [..] is a span that does not wrap, | a place to break, <..> a group with its reading. */
const drawn = (node: ReactNode) =>
  renderToStaticMarkup(node)
    .replace(/<rt[^>]*>.*?<\/rt>/g, '')
    .replace(/<ruby>(.*?)<\/ruby>/g, '‹$1›')
    .replace(/<wbr\/?>/g, '|')
    .replace(/<span class="whitespace-nowrap">(.*?)<\/span>/g, '[$1]')
    .replace(/<(?:span|p|mark)[^>]*>|<\/(?:span|p|mark)>/g, '')
const ja = (text: string, more: Partial<ComponentProps<typeof Ja>> = {}) => drawn(createElement(Ja, { text, furigana: 'always', ...more }))

describe('a reading stays with the character before it', () => {
  it.each([
    ['{少々|しょうしょう}お{待|ま}ちください', '‹少々›[お]‹待›ちください'],
    ['ご{苦労|くろう}さま', '[ご]‹苦労›さま'],
    ['スピーチ{大会|たいかい}', 'スピー[チ]‹大会›'],
    ['お{召|め}し{上|あ}がり', '[お]‹召›[し]‹上›がり'],
    // Several in a row, and two next to each other.
    ['{引|ひ}っ{越|こ}し', '‹引›[っ]‹越›し'],
    ['{取|と}り{扱|あつか}い', '‹取›[り]‹扱›い'],
    ['お{日|に}{本|ほん}', '[お]‹日›‹本›'],
    // A line may end there.
    ['{本|ほん}を{読|よ}む', '‹本›を|‹読›む'],
    ['はい、お{願|ねが}いします', 'はい、|[お]‹願›いします'],
    ['「{本|ほん}」', '「‹本›」'],
  ])('%s', (text, want) => expect(ja(text)).toBe(want))

  it('at the edge of an underlined or highlighted word too', () => {
    const text = 'お{待|ま}ちの{方|かた}'
    expect(ja(text, { mark: { start: 1, end: 3, mode: 'highlight' } })).toBe('[お]‹待›ちの|‹方›')
    expect(ja(text, { mark: { start: 0, end: 1, mode: 'nofuri' } })).toBe('[お]‹待›ちの|‹方›')
  })

  it('and in the words of a blank', () => {
    const words = 'お{待|ま}ちください'
    const html = ja('{少々|しょうしょう}（　）。', { blanks: { [THE_BLANK]: { options: [words], fill: words } } })
    expect(html.match(/\[お\]‹待›ちください/g)).toHaveLength(2)
  })

  it('without a reading there is no span', () => expect(ja('お{待|ま}ちください', { furigana: 'never' })).toBe('お待ちください'))
})

describe('〜 stays with what follows it', () => {
  it.each([
    ['〜てくれる', '[〜て]くれる'],
    ['〜（よ）うとする', '[〜（]よ）|うと|する'],
    ['お〜する', 'お[〜す]る'],
    ['平日9:00〜17:00', '平日|9:00〜|17:00'],
  ])('%s', (text, want) => expect(drawn(createElement(JaText, { text }))).toBe(want))
  it('with a reading: the next character as well, or Chrome breaks after it', () => {
    expect(ja('〜{頭|とう}')).toBe('[〜‹頭›]')
    expect(ja('〜{方|かた}がいい')).toBe('[〜‹方›が]|いい')
    expect(ja('〜{引|ひ}っ{越|こ}す')).toBe('[〜‹引›っ]‹越›す')
  })
})
