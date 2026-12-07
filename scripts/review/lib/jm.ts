/**
 * Review helpers: JMdict lookups (readings of a written form, written forms of a reading, glosses).
 */
import { jmdictFile } from '../../lib/jmdict.ts'
import { readJson, hira, bare } from './data.ts'
import type { VocabItem } from '../../../src/data/schema.ts'

export interface JmForm {
  common: boolean
  text: string
  tags: string[]
}
export interface JmSense {
  partOfSpeech: string[]
  misc?: string[]
  gloss: { text: string }[]
}
export interface JmEntry {
  id: string
  kanji: JmForm[]
  kana: (JmForm & { appliesToKanji: string[] })[]
  sense: JmSense[]
}

export interface Jm {
  byKanji: Map<string, JmEntry[]>
  byKana: Map<string, JmEntry[]>
  /** first character of a written form → written forms that start with it (for inflected homographs) */
  byFirst: Map<string, { e: JmEntry; form: string }[]>
}

export function loadJm(): Jm {
  const file = jmdictFile()
  if (!file) throw new Error('JMdict is not in raw/jmdict')
  const words = readJson<{ words: JmEntry[] }>(file).words
  const byKanji = new Map<string, JmEntry[]>()
  const byKana = new Map<string, JmEntry[]>()
  const byFirst = new Map<string, { e: JmEntry; form: string }[]>()
  const push = <T>(m: Map<string, T[]>, k: string, v: T) => {
    const l = m.get(k)
    if (l) l.push(v)
    else m.set(k, [v])
  }
  for (const e of words) {
    for (const k of e.kanji) {
      push(byKanji, k.text, e)
      push(byFirst, [...k.text][0], { e, form: k.text })
    }
    for (const k of e.kana) push(byKana, hira(k.text), e)
  }
  return { byKanji, byKana, byFirst }
}

/** Kana forms that are not real alternatives: search-only, old or irregular kana. */
const BAD_KANA = ['sk', 'ok', 'ik', 'rk']
const BAD_KANJI = ['sK', 'iK', 'oK', 'rK', 'io']

export interface ReadingInfo {
  reading: string
  entry: JmEntry
  common: boolean
  tags: string[]
}

/** Readings (hiragana) JMdict gives for a written form, with the entry they come from. */
export function readingsOfWritten(jm: Jm, written: string): ReadingInfo[] {
  const out: ReadingInfo[] = []
  for (const e of jm.byKanji.get(written) ?? []) {
    const kForm = e.kanji.find((k) => k.text === written)!
    if (kForm.tags.includes('sK')) continue
    for (const k of e.kana) {
      if (!(k.appliesToKanji.includes('*') || k.appliesToKanji.includes(written))) continue
      if (k.tags.some((t) => BAD_KANA.includes(t))) continue
      out.push({ reading: hira(k.text), entry: e, common: k.common && kForm.common, tags: [...k.tags, ...kForm.tags] })
    }
  }
  return out
}

export interface WrittenInfo {
  written: string
  entry: JmEntry
  common: boolean
  tags: string[]
}

/** Is `written` a JMdict spelling with this reading? Returns the entries. */
export function entriesFor(jm: Jm, written: string, reading: string): { entry: JmEntry; common: boolean; tags: string[] }[] {
  const r = hira(reading)
  const out: { entry: JmEntry; common: boolean; tags: string[] }[] = []
  for (const e of jm.byKanji.get(written) ?? []) {
    const kForm = e.kanji.find((k) => k.text === written)!
    for (const k of e.kana) {
      if (hira(k.text) !== r) continue
      if (!(k.appliesToKanji.includes('*') || k.appliesToKanji.includes(written))) continue
      out.push({ entry: e, common: kForm.common, tags: [...kForm.tags, ...k.tags] })
    }
  }
  return out
}

export const isRareKanjiForm = (tags: readonly string[]) => tags.some((t) => BAD_KANJI.includes(t))

export function normGloss(g: string): string {
  return g
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/（[^）]*）/g, ' ')
    .replace(/[.,;:!?"“”…]/g, ' ')
    .replace(/^\s*(to be|to|a|an|the)\s+/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function normZh(g: string): string {
  return g
    .replace(/（[^）]*）/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/[，。、；：！？…．·\s「」『』～〜~]/g, '')
    .replace(/的$/, '')
    .replace(/地$/, '')
    .trim()
}

/** The JMdict entry of a vocabulary item (by spelling and reading; kana words by reading and the best gloss overlap). */
export function entryOf(jm: Jm, v: VocabItem): JmEntry | undefined {
  const w = bare(v.word)
  const r = hira(bare(v.reading))
  const site = new Set(v.meanings.en.map(normGloss))
  const score = (e: JmEntry) => {
    let n = 0
    e.sense.forEach((s, i) => {
      for (const g of s.gloss) if (site.has(normGloss(g.text))) n += i === 0 ? 3 : 1
    })
    return n
  }
  let cands = entriesFor(jm, w, r).map((x) => x.entry)
  if (cands.length === 0) {
    cands = (jm.byKana.get(hira(w)) ?? []).filter((e) => e.kana.some((k) => hira(k.text) === r))
    if (cands.length === 0) cands = jm.byKana.get(r) ?? []
  }
  if (cands.length === 0) return undefined
  return cands.slice().sort((a, b) => score(b) - score(a))[0]
}

/** Normalised glosses of the first `senses` senses. */
export function glossSet(e: JmEntry | undefined, senses = 2): Set<string> {
  const out = new Set<string>()
  if (!e) return out
  for (const s of e.sense.slice(0, senses)) {
    if ((s.misc ?? []).some((m) => m === 'arch' || m === 'obs' || m === 'rare')) continue
    for (const g of s.gloss) {
      const n = normGloss(g.text)
      if (n) out.add(n)
    }
  }
  return out
}

/** Conjugation group from JMdict part-of-speech tags. */
export function jmGroup(e: JmEntry): 1 | 2 | 3 | 'i' | undefined {
  const pos = new Set(e.sense.flatMap((s) => s.partOfSpeech))
  for (const p of pos) if (p.startsWith('v5')) return 1
  if (pos.has('v1') || pos.has('v1-s')) return 2
  if (pos.has('vk') || pos.has('vs-i') || pos.has('vs-s')) return 3
  if (pos.has('adj-i') || pos.has('adj-ix')) return 'i'
  return undefined
}
