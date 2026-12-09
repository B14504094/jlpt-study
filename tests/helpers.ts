import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { CheckpointDataSchema, GrammarFileSchema, VocabItemSchema } from '../src/data/schema.ts'
import type { LevelContent } from '../src/lib/checkpoint.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import type { McQuestion, Txt } from '../src/lib/types.ts'

const read = (path: string): unknown => JSON.parse(readFileSync(fileURLToPath(new URL(`../src/data/${path}`, import.meta.url)), 'utf8'))

/** The published N5 data, so the generators are tested against real content. */
export const n5: LevelContent = {
  level: 'N5',
  vocab: z.array(VocabItemSchema).parse(read('vocab/n5.json')),
  grammar: GrammarFileSchema.parse(read('grammar/n5.json')).points,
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
    vocab: readT<import('../src/data/schema.ts').VocabItem[]>(`vocab/${c}.json`),
    grammar: readT<{ points: import('../src/data/schema.ts').GrammarPoint[] }>(`grammar/${c}.json`).points,
    listening: readT<{ items: import('../src/data/schema.ts').ListeningItem[] }>(`listening/${c}.json`).items,
    path: readT<import('../src/data/schema.ts').PathFile>(`path/${c}.json`),
    kanji: readT<{ kanji: import('../src/data/schema.ts').Kanji[] }>(`kanji/${c}.json`).kanji,
    strokes: readT<import('../src/data/schema.ts').StrokeFile>(`strokes/${c}.json`),
  }
}

/** Data files by path under src/data (stroke and parts files). */
export const dataFile = <T,>(path: string) => read(path) as T
