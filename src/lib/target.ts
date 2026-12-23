import type { VocabItem } from '../data/schema.ts'
import type { OwnSentence } from './checked.ts'
import { parseFurigana, splitAt, stripFurigana, type Seg } from './furigana.ts'

/** Where a word stands in its example sentence. */
export interface Target {
  start: number
  end: number
  before: Seg[]
  mid: Seg[]
  after: Seg[]
}

/**
 * The example's target as a whole furigana group (or kana run): an occurrence that cuts through
 * a ruby group is no match, so 段 is not found inside {階段|かいだん} or {一段|いちだん}.
 */
export function findTarget(v: VocabItem): Target | undefined {
  const { ja: text, target } = v.example
  if (!target) return undefined
  const segs = parseFurigana(v.example.furigana)
  const cuts: number[] = [] // offsets inside a ruby group, where the target may not start or end
  let pos = 0
  for (const s of segs) {
    if (s.rt !== undefined && s.base.length > 1) for (let i = pos + 1; i < pos + s.base.length; i++) cuts.push(i)
    pos += s.base.length
  }
  for (let start = text.indexOf(target); start >= 0; start = text.indexOf(target, start + 1)) {
    const end = start + target.length
    if (cuts.includes(start) || cuts.includes(end)) continue
    return { start, end, ...splitAt(segs, start, end) }
  }
  return undefined
}

/** The word with the sentence of one question as its example. */
export function withSentence(v: VocabItem, s: OwnSentence | true | undefined): VocabItem {
  if (!s || s === true) return v
  const example = { ...v.example, ...s }
  return { ...v, example: { ...example, ja: stripFurigana(example.furigana) } }
}
