/**
 * The "free question" test for readers of Chinese: can someone who knows no Japanese pick the answer by matching
 * characters? The prompt and the options are written in Traditional characters (OpenCC, Japanese → Taiwan, and the
 * Taiwan forms of the kanji notes); when the right option alone shares the most characters with the prompt, it is.
 */
import * as OpenCC from 'opencc-js'
import { stripFurigana } from '../../src/lib/furigana.ts'
import { taiwanForm, type ZhKanji } from './zhWords.ts'

const convert = OpenCC.Converter({ from: 'jp', to: 'tw' })
const HAN = /\p{Script=Han}/u
/** Letters only: brackets, dots and 〜 match nothing. */
const LETTER = /[\p{L}々ー]/u

export type TaiwanForms = ReadonlyMap<string, ZhKanji>

/** Text as a reader of Chinese sees it: without furigana, in Traditional characters. */
export function traditional(text: string, kanji?: TaiwanForms): string {
  const plain = stripFurigana(text)
  return convert(kanji ? [...plain].map((c) => (kanji.get(c)?.tw && HAN.test(c) ? taiwanForm(c, kanji.get(c)) : c)).join('') : plain)
}

const letters = (text: string, only?: RegExp) => new Set([...text].filter((c) => LETTER.test(c) && (!only || only.test(c))))
const shared = (a: ReadonlySet<string>, b: ReadonlySet<string>) => [...a].filter((c) => b.has(c)).length

/** Does option `answer`, alone, share the most characters with the prompt? By every letter, or by the kanji alone. */
export function isFree(prompt: string, options: readonly string[], answer: number, kanji?: TaiwanForms): boolean {
  const [q, ...opts] = [prompt, ...options].map((x) => traditional(x, kanji))
  return [undefined, HAN].some((only) => {
    const n = opts.map((o) => shared(letters(q, only), letters(o, only)))
    return n[answer] > 0 && n.every((x, i) => i === answer || x < n[answer])
  })
}

/** The same by the kanji alone: for sentences, where particles and endings match by chance. */
export function isFreeByKanji(prompt: string, options: readonly string[], answer: number, kanji?: TaiwanForms): boolean {
  const [q, ...opts] = [prompt, ...options].map((x) => letters(traditional(x, kanji), HAN))
  const n = opts.map((o) => shared(q, o))
  return n[answer] > 0 && n.every((x, i) => i === answer || x < n[answer])
}

/** The pairs of a matching game that are free: the right card shares the most with its left card, alone among the cards. */
export const freePairs = (pairs: readonly { left: string; right: string }[], kanji?: TaiwanForms): number[] =>
  pairs.flatMap((p, i) => (isFree(p.left, pairs.map((x) => x.right), i, kanji) ? [i] : []))
