/**
 * Words for a reader of Chinese (src/lib/readerPath.ts), derived by the merge into a vocabulary item's `zh`:
 *
 * - `false`: a false friend, written like a Chinese word that means something else. The kanji notes' lists
 *   (content/kanji/<level>/notes.json `falseFriends`: 手紙, 勉強…, with an explanation), and the other words that
 *   judges found to mislead (content/vocab/false-friends.json, by word id: 床, 払う). The word's kanji have no say in it.
 * - `same`: its kanji, in their Taiwan form, are written in its Chinese meaning (学生 → 學生, 高い → 高). A kanji
 *   whose other words mislead (生 in 先生) does not change that: this word means what it means in Chinese.
 *
 * The Taiwan form of a kanji: `tw` from the notes, else OpenCC's Japanese → Taiwan table (opencc-js, Apache-2.0),
 * except where Taiwan writes it as Japan does (OPENCC_TAIWAN_SAME).
 */
import * as OpenCC from 'opencc-js'
import { readingOf, stripFurigana } from '../../src/lib/furigana.ts'
import type { KanjiTag } from '../../src/lib/readerPath.ts'
import { OPENCC_TAIWAN_SAME } from './checks.ts'

const KANJI = /[㐀-鿿豈-﫿々]/u
const openccTw = OpenCC.Converter({ from: 'jp', to: 'tw' })

export interface ZhKanji {
  tags: readonly KanjiTag[]
  tw?: string
}

export interface ZhContext {
  /** Every kanji with notes, of every level. */
  kanji: ReadonlyMap<string, ZhKanji>
  /** False friends of every level, written form and reading (粋|いき: 粋 read すい means what it does in Chinese). */
  falseFriends: ReadonlySet<string>
  /** Ids of the other words that mislead (content/vocab/false-friends.json). */
  misleading: ReadonlySet<string>
}

/** The Taiwan form of one kanji. */
export function taiwanForm(char: string, k: ZhKanji | undefined): string {
  if (k?.tw) return k.tw
  if (OPENCC_TAIWAN_SAME.has(char)) return char
  return openccTw(char)
}

/** The runs of kanji in a word (食べ物 → 食, 物). */
const kanjiRuns = (word: string) => word.match(/[㐀-鿿豈-﫿々]+/gu) ?? []

export function zhOf(id: string, word: string, reading: string, zhMeanings: readonly string[], ctx: ZhContext): 'same' | 'false' | undefined {
  const plain = stripFurigana(word)
  if (!KANJI.test(plain)) return undefined
  if (ctx.falseFriends.has(`${plain}|${reading}`) || ctx.misleading.has(id)) return 'false'
  const chars = [...plain].filter((c) => KANJI.test(c) && c !== '々')
  const runs = kanjiRuns(plain).map((r) => [...r].map((c) => (c === '々' ? c : taiwanForm(c, ctx.kanji.get(c)))).join(''))
  const meaning = zhMeanings.join('、')
  const written = runs.every((r) => meaning.includes(r))
  const tagged = (c: string, t: KanjiTag) => !!ctx.kanji.get(c)?.tags.includes(t)
  if (written && !chars.some((c) => tagged(c, 'japanOnly'))) return 'same'
  return undefined
}

/** The context from every level's notes. */
export function zhContext(notes: readonly { kanji: readonly ({ char: string } & ZhKanji)[]; falseFriends: readonly { ja: string }[] }[], misleading: readonly string[]): ZhContext {
  return {
    kanji: new Map(notes.flatMap((n) => n.kanji.map((k) => [k.char, { tags: k.tags, ...(k.tw ? { tw: k.tw } : {}) }] as const))),
    misleading: new Set(misleading),
    falseFriends: new Set(notes.flatMap((n) => n.falseFriends.map((f) => `${stripFurigana(f.ja)}|${readingOf(f.ja)}`))),
  }
}
