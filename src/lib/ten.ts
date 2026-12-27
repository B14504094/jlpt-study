import { parseFurigana } from './furigana.ts'

/**
 * 十 before a counter: 三十ページ is さんじゅっページ. じっ is the older standard and as right; じゅう is heard too, so it
 * counts when typed, but nothing on the site is written so (`npm run validate`).
 */
const SOUNDS: Record<string, string> = {
  キロ: 'キロ',
  ページ: 'ページ',
  パーセント: 'パーセント',
  センチ: 'センチ',
  回: 'かい',
  個: 'こ',
  階: 'かい',
  歳: 'さい',
  冊: 'さつ',
  // (十分 is also じゅうぶん, "enough": that is not a count.)
  分: '[ふぷ]ん',
  本: '[ほぽ]ん',
  杯: '[はぱ]い',
  匹: '[ひぴ]き',
}
const COUNTERS = Object.keys(SOUNDS).join('|')
const TEN = '(じゅう|じゅっ|じっ)'

/** Where 十 stands before a counter in a text (furigana markup): its place in the reading of the whole text. */
function tens(markup: string): { reading: string; places: { at: number; ten: string }[] } {
  const segs = parseFurigana(markup)
  const places: { at: number; ten: string }[] = []
  let reading = ''
  segs.forEach((s, i) => {
    const start = reading.length
    reading += s.rt ?? s.base
    if (s.rt === undefined) return
    // In one group with its counter: {三十分|さんじゅっぷん}.
    for (const [, counter] of s.base.matchAll(new RegExp(`十(${COUNTERS})`, 'g')))
      for (const m of s.rt.matchAll(new RegExp(`${TEN}(?=${SOUNDS[counter]})`, 'g'))) places.push({ at: start + m.index, ten: m[1] })
    // At the end of its group: {三十|さんじゅっ}ページ, {三十|さんじゅっ}{分|ぷん}.
    const next = segs[i + 1]
    const counter = s.base.endsWith('十') && next && new RegExp(`^(${COUNTERS})`).exec(next.base)?.[1]
    const m = counter && (next.rt === undefined || new RegExp(`^${SOUNDS[counter]}`).test(next.rt)) && new RegExp(`${TEN}$`).exec(s.rt)
    if (m) places.push({ at: start + m.index, ten: m[1] })
  })
  return { reading, places }
}

/** The other ways to read a text in which 十 stands before a counter; none for any other text. */
export function otherTens(markup: string): string[] {
  const { reading, places } = tens(markup)
  const soft: Record<string, string> = { ぷ: 'ふ', ぽ: 'ほ', ぱ: 'は', ぴ: 'ひ' }
  let out = [reading]
  // (From the last to the first, so that the places before it stay right.)
  for (const { at, ten } of [...places].sort((a, b) => b.at - a.at))
    out = out.flatMap((r) => {
      const [before, after] = [r.slice(0, at), r.slice(at + ten.length)]
      // じゅうぷん, and じゅうふん as the counter is read by itself.
      return [`${before}じゅっ${after}`, `${before}じっ${after}`, `${before}じゅう${after}`, ...(soft[after[0]] ? [`${before}じゅう${soft[after[0]]}${after.slice(1)}`] : [])]
    })
  return [...new Set(out)].filter((r) => r !== reading)
}

/** The places where 十 before a counter is read じゅう. */
export function looseTens(markup: string): string[] {
  const { reading, places } = tens(markup)
  return places.filter((p) => p.ten === 'じゅう').map(({ at }) => `…${reading.slice(Math.max(0, at - 4), at + 8)}…`)
}
