/**
 * Review helpers: split a word's reading into the reading of each kanji, and
 * label the wrong readings `mutateReading` makes so their plausibility can be judged.
 */
import type { Kanji } from '../../../src/data/schema.ts'
import { hira } from './data.ts'

export interface KanjiReadings {
  on: Set<string>
  kun: Set<string>
}

const VOICE: Record<string, string[]> = {
  か: ['が'], き: ['ぎ'], く: ['ぐ'], け: ['げ'], こ: ['ご'],
  さ: ['ざ'], し: ['じ'], す: ['ず'], せ: ['ぜ'], そ: ['ぞ'],
  た: ['だ'], ち: ['ぢ', 'じ'], つ: ['づ', 'ず'], て: ['で'], と: ['ど'],
  は: ['ば', 'ぱ'], ひ: ['び', 'ぴ'], ふ: ['ぶ', 'ぷ'], へ: ['べ', 'ぺ'], ほ: ['ぼ', 'ぽ'],
}

function voiced(r: string): string[] {
  return (VOICE[r[0]] ?? []).map((x) => x + r.slice(1))
}

function onVariants(r: string): string[] {
  const out = [r, ...voiced(r)]
  if (r.length >= 2 && 'つくちき'.includes(r[r.length - 1])) {
    const s = r.slice(0, -1) + 'っ'
    out.push(s, ...voiced(s))
  }
  return out
}

const I_ROW: Record<string, string> = { う: 'い', く: 'き', ぐ: 'ぎ', す: 'し', つ: 'ち', ぬ: 'に', ぶ: 'び', む: 'み', る: 'り' }

function kunVariants(k: string): string[] {
  const clean = hira(k).replace(/-/g, '')
  const [base, okuri = ''] = clean.split('.')
  const out = new Set<string>([base])
  if (okuri) {
    out.add(base + okuri)
    out.add(base + okuri.slice(0, -1))
    const last = okuri[okuri.length - 1]
    if (I_ROW[last]) out.add(base + okuri.slice(0, -1) + I_ROW[last])
  }
  return [...out].filter(Boolean).flatMap((s) => [s, ...voiced(s)])
}

export function buildKanjiReadings(kanji: readonly Kanji[]): Map<string, KanjiReadings> {
  const map = new Map<string, KanjiReadings>()
  for (const k of kanji) {
    const r = map.get(k.char) ?? { on: new Set<string>(), kun: new Set<string>() }
    for (const o of k.on) for (const v of onVariants(hira(o).replace(/-/g, ''))) r.on.add(v)
    for (const u of k.kun) for (const v of kunVariants(u)) r.kun.add(v)
    map.set(k.char, r)
  }
  return map
}

/** Do two kanji share a reading (an on reading, or a kun stem)? */
export function shareReading(a: string, b: string, K: Map<string, KanjiReadings>): boolean {
  const x = K.get(a)
  const y = K.get(b)
  if (!x || !y) return false
  for (const r of x.on) if (y.on.has(r)) return true
  for (const r of x.kun) if (y.kun.has(r)) return true
  return false
}

export interface Chunk {
  ch: string
  r: string
  start: number
  type: 'on' | 'kun' | 'kana' | '?'
}

const KANA_RE = /[぀-ゟ゠-ヿ]/

/** Reading of each character of `base` (kanji get the part of `reading` that is theirs). */
export function chunk(base: string, readingIn: string, K: Map<string, KanjiReadings>): Chunk[] {
  const chars = [...base]
  const reading = hira(readingIn)
  const memo = new Map<string, { cost: number; chunks: Chunk[] } | null>()
  const go = (i: number, j: number): { cost: number; chunks: Chunk[] } | null => {
    if (i === chars.length) return j === reading.length ? { cost: 0, chunks: [] } : null
    const key = `${i},${j}`
    if (memo.has(key)) return memo.get(key)!
    let best: { cost: number; chunks: Chunk[] } | null = null
    const ch = chars[i]
    const consider = (len: number, type: Chunk['type'], cost: number) => {
      const rest = go(i + 1, j + len)
      if (!rest) return
      const total = rest.cost + cost
      if (!best || total < best.cost) best = { cost: total, chunks: [{ ch, r: reading.slice(j, j + len), start: j, type }, ...rest.chunks] }
    }
    if (KANA_RE.test(ch)) {
      if (hira(ch) === reading[j]) consider(1, 'kana', 0)
      else if (ch === 'ー') consider(1, 'kana', 0)
    } else {
      const src = ch === '々' && i > 0 ? K.get(chars[i - 1]) : K.get(ch)
      for (let len = 1; len <= 6 && j + len <= reading.length; len++) {
        const part = reading.slice(j, j + len)
        if (src?.on.has(part)) consider(len, 'on', 0)
        else if (src?.kun.has(part)) consider(len, 'kun', 0.01)
        else consider(len, '?', 10 + len)
      }
    }
    memo.set(key, best)
    return best
  }
  return go(0, 0)?.chunks ?? [{ ch: base, r: reading, start: 0, type: '?' }]
}

export function morae(r: string): number {
  return [...r].filter((c) => !'ゃゅょぁぃぅぇぉゎ'.includes(c)).length
}

// ---------- the mutations of mutateReading, with labels ----------

const VOICED: Record<string, string> = {
  か: 'が', き: 'ぎ', く: 'ぐ', け: 'げ', こ: 'ご', さ: 'ざ', し: 'じ', す: 'ず', せ: 'ぜ', そ: 'ぞ',
  た: 'だ', て: 'で', と: 'ど', は: 'ば', ひ: 'び', ふ: 'ぶ', へ: 'べ', ほ: 'ぼ',
}
const UNVOICED: Record<string, string> = Object.fromEntries(Object.entries(VOICED).map(([a, b]) => [b, a]))
const LONG_O = 'おこそとのほもよろごぞどぼぽょ'
const LONG_U = 'うくすつぬふむゆるぐずぶぷゅ'
const DOUBLES = 'かきくけこさしすせそたちつてとぱぴぷぺぽ'
const SWAPS: [string, string][] = [['ょ', 'ゅ'], ['ゅ', 'ょ'], ['じ', 'ち'], ['つ', 'す'], ['し', 'ち'], ['え', 'い'], ['ば', 'ま'], ['な', 'ら']]

export type MutType = 'voice' | 'longRemove' | 'longAdd' | 'iRemove' | 'sokuonRemove' | 'sokuonAdd' | 'nRemove' | 'swap'

export interface Mutation {
  s: string
  type: MutType
  /** Index (in the original reading) of the kana changed, lengthened, or before which っ was put. */
  at: number
}

/** The same strings as `mutateReading` (src/lib/checkpoint.ts), each with how it was made. */
export function typedMutations(reading: string): Mutation[] {
  const out: Mutation[] = []
  const chars = [...reading]
  const put = (arr: string[], type: MutType, at: number) => {
    const s = arr.join('')
    if (s && s !== reading) out.push({ s, type, at })
  }
  chars.forEach((ch, i) => {
    const swapVoice = VOICED[ch] ?? UNVOICED[ch]
    if (swapVoice) put([...chars.slice(0, i), swapVoice, ...chars.slice(i + 1)], 'voice', i)
    const prev = chars[i - 1]
    if (ch === 'う' && prev && (LONG_O.includes(prev) || LONG_U.includes(prev))) put([...chars.slice(0, i), ...chars.slice(i + 1)], 'longRemove', i)
    if ((LONG_O.includes(ch) || LONG_U.includes(ch)) && chars[i + 1] !== 'う' && ch !== 'う') {
      put([...chars.slice(0, i + 1), 'う', ...chars.slice(i + 1)], 'longAdd', i)
    }
    if (ch === 'い' && prev && 'えけせてねへめれげぜでべ'.includes(prev)) put([...chars.slice(0, i), ...chars.slice(i + 1)], 'iRemove', i)
    if (ch === 'っ') put([...chars.slice(0, i), ...chars.slice(i + 1)], 'sokuonRemove', i)
    if (i > 0 && DOUBLES.includes(ch) && prev !== 'っ' && prev !== 'ん') put([...chars.slice(0, i), 'っ', ...chars.slice(i)], 'sokuonAdd', i)
    if (ch === 'ん' && chars.length > 2) put([...chars.slice(0, i), ...chars.slice(i + 1)], 'nRemove', i)
    for (const [a, b] of SWAPS) if (ch === a) put([...chars.slice(0, i), b, ...chars.slice(i + 1)], 'swap', i)
  })
  return out
}

export type Verdict = 'ok' | 'native-odd' | 'impossible'

/**
 * Is a mutated reading something a learner could believe?
 * - `impossible`: breaks the shape of a Sino-Japanese reading (a long vowel after the
 *   second mora: こく → こくう / こうく; っ put inside a reading or after a two-mora
 *   reading: がく → がっく, がく|せい → がくっせい), or changes kana printed in the word.
 * - `native-odd`: a long vowel or っ added inside a native (kun) reading (なつ → なつう).
 * - `ok`: everything else.
 */
export function judge(chunks: readonly Chunk[], m: Mutation): Verdict {
  const idx = chunks.findIndex((c) => m.at >= c.start && m.at < c.start + c.r.length)
  if (idx < 0) return 'ok'
  const c = chunks[idx]
  if (c.type === 'kana') return 'impossible'
  if (m.type === 'longAdd') {
    if (c.type === 'on') return morae(c.r) === 1 ? 'ok' : 'impossible'
    return 'native-odd'
  }
  if (m.type === 'sokuonAdd') {
    const off = m.at - c.start
    if (off > 0) return c.type === 'on' ? 'impossible' : 'native-odd'
    const p = chunks[idx - 1]
    if (!p) return 'ok'
    if (p.type === 'on') return morae(p.r) === 1 ? 'ok' : 'impossible'
    return 'native-odd'
  }
  return 'ok'
}
