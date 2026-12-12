import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { CheckpointDataSchema, GrammarFileSchema, VocabItemSchema, type GrammarPoint, type Kanji, type VocabItem } from '../src/data/schema.ts'
import { expandGrammar, expandKanji, expandVocab, type CheckedFile, type Lookup } from '../src/lib/checked.ts'
import type { LevelContent } from '../src/lib/checkpoint.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import type { McQuestion, Txt } from '../src/lib/types.ts'

const read = (path: string): unknown => JSON.parse(readFileSync(fileURLToPath(new URL(`../src/data/${path}`, import.meta.url)), 'utf8'))

const CODES = ['n5', 'n4', 'n3', 'n2', 'n1'] as const
let lookup: Lookup | undefined
const raw = {
  vocab: (c: string) => read(`vocab/${c}.json`) as VocabItem[],
  grammar: (c: string) => (read(`grammar/${c}.json`) as { points: GrammarPoint[] }).points,
  kanji: (c: string) => (read(`kanji/${c}.json`) as { kanji: Kanji[] }).kanji,
}
const everything = (): Lookup =>
  (lookup ??= {
    vocab: new Map(CODES.flatMap(raw.vocab).map((v) => [v.id, v])),
    grammar: new Map(CODES.flatMap(raw.grammar).map((p) => [p.id, p])),
    kanji: new Map(CODES.flatMap(raw.kanji).map((k) => [k.id, k])),
  })

/** The judged option sets of a level, as scripts/vite-lesson-data.ts adds them to the items. */
export const checkedFile = (level: string): CheckedFile => {
  const path = `checked/${level.toLowerCase()}.json`
  return existsSync(fileURLToPath(new URL(`../src/data/${path}`, import.meta.url))) ? (read(path) as CheckedFile) : { vocab: {}, grammar: {}, kanji: {} }
}
export const withCheckedVocab = (vs: readonly VocabItem[], level: string): VocabItem[] => {
  const f = checkedFile(level).vocab
  return vs.map((v) => (f[v.id] ? { ...v, checked: expandVocab(v, f[v.id], everything()) } : v))
}
export const withCheckedGrammar = (ps: readonly GrammarPoint[], level: string): GrammarPoint[] => {
  const f = checkedFile(level).grammar
  return ps.map((p) => (f[p.id] ? { ...p, checked: expandGrammar(f[p.id], everything()) } : p))
}
export const withCheckedKanji = (ks: readonly Kanji[], level: string): Kanji[] => {
  const f = checkedFile(level).kanji
  return ks.map((k) => (f[k.id] ? { ...k, checked: expandKanji(f[k.id], everything()) } : k))
}

/** The published N5 data, so the generators are tested against real content. */
export const n5: LevelContent = {
  level: 'N5',
  vocab: withCheckedVocab(z.array(VocabItemSchema).parse(read('vocab/n5.json')), 'N5'),
  grammar: withCheckedGrammar(GrammarFileSchema.parse(read('grammar/n5.json')).points, 'N5'),
  checkpoint: CheckpointDataSchema.parse(read('checkpoint/n5.json')),
}

/** Ids of every published grammar point, at every level that has grammar so far. */
export const allGrammarIds = new Set(
  ['n5', 'n4', 'n3', 'n2', 'n1'].flatMap((lv) => {
    try {
      return GrammarFileSchema.parse(read(`grammar/${lv}.json`)).points.map((p) => p.id)
    } catch {
      return []
    }
  }),
)

export const txt = (t: Txt): string => (t.t === 'ja' ? stripFurigana(t.furi) : `${t.text.en} / ${t.text.zhHant}`)

export function mc(id: string, answer: number, extra: Partial<McQuestion> = {}): McQuestion {
  return {
    kind: 'mc',
    qid: `q-${id}`,
    variant: 'ja2m',
    itemIds: [id],
    options: ['a', 'b', 'c', 'd'].map((o) => ({ t: 'ja', furi: o })),
    answer,
    ...extra,
  }
}

/** A level's published content with its path, as the practice generators get it. */
export function levelFiles(l: 'N5' | 'N4' | 'N3' | 'N2' | 'N1') {
  const c = l.toLowerCase()
  const readT = <T,>(p: string) => read(p) as T
  return {
    level: l,
    vocab: withCheckedVocab(raw.vocab(c), l),
    grammar: withCheckedGrammar(raw.grammar(c), l),
    listening: readT<{ items: import('../src/data/schema.ts').ListeningItem[] }>(`listening/${c}.json`).items,
    path: readT<import('../src/data/schema.ts').PathFile>(`path/${c}.json`),
    kanji: withCheckedKanji(raw.kanji(c), l),
    strokes: readT<import('../src/data/schema.ts').StrokeFile>(`strokes/${c}.json`),
  }
}

/** Data files by path under src/data (stroke and parts files). */
export const dataFile = <T,>(path: string) => read(path) as T
