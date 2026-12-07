/**
 * How a vocabulary entry conjugates: its verb group or adjective type.
 * The fields are stored on every verb and adjective (`verbGroup`, `adjType`);
 * this module derives them from the part of speech at import time and checks
 * them at validation time.
 */
import type { Pos } from '../data/schema.ts'
import { conjugate, type AdjType, type ConjGroup, type VerbGroup, type Written } from './conjugate.ts'

export interface Classified {
  word: string
  reading: string
  pos: readonly Pos[]
  verbGroup?: VerbGroup
  adjType?: AdjType
}

const VERB_POS: readonly Pos[] = ['v5', 'v1', 'vk', 'vs', 'vz']
const ADJ_POS: readonly Pos[] = ['adj-i', 'adj-na']

export function isVerbPos(pos: readonly Pos[]): boolean {
  return pos.some((p) => VERB_POS.includes(p))
}

export function isAdjPos(pos: readonly Pos[]): boolean {
  return pos.some((p) => ADJ_POS.includes(p))
}

/** 五段 → 1, 一段 → 2, 来る, する (also nouns that take する) and 〜ずる → 3. */
export function verbGroupOf(pos: readonly Pos[]): VerbGroup | undefined {
  if (pos.includes('v5')) return 1
  if (pos.includes('v1')) return 2
  if (pos.includes('vk') || pos.includes('vs') || pos.includes('vz')) return 3
  return undefined
}

export function adjTypeOf(pos: readonly Pos[]): AdjType | undefined {
  if (pos.includes('adj-i')) return 'i'
  if (pos.includes('adj-na')) return 'na'
  return undefined
}

/**
 * A copy of an entry with `verbGroup` / `adjType` set from its part of speech
 * (written right after `pos`, removed when the word does not conjugate).
 */
export function withWordClass<T extends { pos: readonly Pos[] }>(w: T): T & { verbGroup?: VerbGroup; adjType?: AdjType } {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(w)) {
    if (key === 'verbGroup' || key === 'adjType') continue
    out[key] = value
    if (key === 'pos') {
      const verbGroup = verbGroupOf(w.pos)
      const adjType = adjTypeOf(w.pos)
      if (verbGroup !== undefined) out.verbGroup = verbGroup
      if (adjType !== undefined) out.adjType = adjType
    }
  }
  return out as T & { verbGroup?: VerbGroup; adjType?: AdjType }
}

/** Why the `verbGroup` / `adjType` fields of an entry are wrong. Empty when they are fine. */
export function wordClassProblems(w: Classified): string[] {
  const out: string[] = []
  const bare: Written = { word: w.word.replace(/〜/g, ''), reading: w.reading.replace(/〜/g, '') }

  if (isVerbPos(w.pos)) {
    if (w.verbGroup === undefined) out.push('verb without verbGroup (1 = 五段, 2 = 一段, 3 = する / 来る)')
    else {
      const need: Record<VerbGroup, readonly Pos[]> = { 1: ['v5'], 2: ['v1'], 3: ['vk', 'vs', 'vz'] }
      if (!need[w.verbGroup].some((p) => w.pos.includes(p))) {
        out.push(`verbGroup ${w.verbGroup} does not match the part of speech (${w.pos.join(', ')})`)
      } else if (!conjugate(bare.word, bare.reading, w.verbGroup, 'masu')) {
        out.push(`verbGroup ${w.verbGroup}: the word cannot be conjugated in that group`)
      }
    }
  } else if (w.verbGroup !== undefined) out.push('verbGroup on a word that is not a verb')

  if (isAdjPos(w.pos)) {
    if (w.adjType === undefined) out.push('adjective without adjType ("i" or "na")')
    else if (!w.pos.includes(w.adjType === 'i' ? 'adj-i' : 'adj-na')) {
      out.push(`adjType "${w.adjType}" does not match the part of speech (${w.pos.join(', ')})`)
    } else if (!conjugate(bare.word, bare.reading, w.adjType, 'past')) {
      out.push(`adjType "${w.adjType}": the word cannot be conjugated as that type`)
    }
  } else if (w.adjType !== undefined) out.push('adjType on a word that is not an adjective')

  return out
}

export interface Conjugable extends Written {
  group: ConjGroup
}

/**
 * The dictionary form to conjugate for an entry, or undefined when it does not
 * conjugate. A noun that takes する (勉強) becomes 勉強する; a leading 〜 is dropped.
 */
export function conjugableOf(w: Classified, prefer: 'verb' | 'adj' = 'verb'): Conjugable | undefined {
  const word = w.word.replace(/〜/g, '')
  const reading = w.reading.replace(/〜/g, '')
  const asVerb = (): Conjugable | undefined => {
    if (w.verbGroup === undefined) return undefined
    const dict = conjugate(word, reading, w.verbGroup, 'dict')
    return dict ? { word: dict.word, reading: dict.reading, group: w.verbGroup } : undefined
  }
  const asAdj = (): Conjugable | undefined => (w.adjType === undefined ? undefined : { word, reading, group: w.adjType })
  return prefer === 'verb' ? (asVerb() ?? asAdj()) : (asAdj() ?? asVerb())
}
