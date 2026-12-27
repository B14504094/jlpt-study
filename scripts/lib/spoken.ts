import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { LEVELS, type Level, type Speaker } from '../../src/data/schema.ts'
import { wordFurigana } from '../../src/lib/furigana.ts'
import { extraDictation } from '../../src/lib/extra.ts'
import { kanaList } from '../../src/lib/kanaChart.ts'
import { examplesFor } from '../../src/lib/kanaExamples.ts'
import { heardNumbers, NUMBER_KINDS } from '../../src/lib/practiceGen.ts'
import { transcript } from '../../src/lib/reading.ts'

/**
 * Everything the site says aloud, once: the lines of the listening exercises and the mock tests, words, example
 * sentences, the dialogues and lists of the chapters, kana and numbers. (Only the forms of the conjugation table are made
 * up on the spot: they are left to the voice of the device.)
 */
export type SpokenKind = 'listening' | 'word' | 'sentence'
export interface Spoken {
  /** With furigana: what is read is exactly what the learner sees over the kanji. */
  markup: string
  speaker: Speaker
  kind: SpokenKind
  /** The lowest level it is met in. */
  level: Level
  /** The melody the chapter about it draws: after which mora the voice falls (0: it does not). */
  accent?: number
}

const DATA = join(import.meta.dirname, '../../src/data')
// biome-ignore lint: the walk reads files of every shape
type Any = any
const read = (p: string): Any => JSON.parse(readFileSync(join(DATA, p), 'utf8'))

export function allSpoken(): Spoken[] {
  const out = new Map<string, Spoken>()
  const rank = (l: Level) => LEVELS.indexOf(l)
  const add = (markup: string | undefined, kind: SpokenKind, level: Level, speaker: Speaker = 'N') => {
    if (!markup || !/[぀-ヿ㐀-鿿0-9A-Za-z]/.test(markup)) return
    const key = speaker + markup
    const old = out.get(key)
    if (!old) out.set(key, { markup, speaker, kind, level })
    else if (rank(level) < rank(old.level)) old.level = level
  }
  const word = (v: Any, level: Level) => {
    add(wordFurigana(v.word, v.reading), 'word', level)
    add(v.example?.furigana, 'sentence', level)
  }
  const clips = (o: Any, level: Level): void => {
    if (Array.isArray(o)) o.forEach((x) => clips(x, level))
    else if (o && typeof o === 'object') {
      if (Array.isArray(o.script) && o.format) for (const l of transcript(o)) add(l.ja, 'listening', level, l.speaker as Speaker)
      else Object.values(o).forEach((x) => clips(x, level))
    }
  }
  for (const level of LEVELS) {
    const f = `${level.toLowerCase()}.json`
    for (const d of ['listening', 'mock', 'more']) if (readdirSync(join(DATA, d)).includes(f)) clips(read(`${d}/${f}`), level)
    for (const v of read(`vocab/${f}`)) word(v, level)
    for (const v of read(`old/${f}`)) word(v, level)
    for (const p of read(`grammar/${f}`).points) for (const e of p.examples) add(e.furigana, 'sentence', level)
    for (const x of read(`kanji/${f}`).falseFriends ?? []) add(x.ja, 'word', level)
    for (const d of read(`drills/${f}`)) if (d.mode === 'hear') add(d.ja, 'sentence', level)
    for (const s of read(`extra/${f}`).sentences) add(extraDictation(s)?.word, 'sentence', level)
  }
  for (const f of readdirSync(join(DATA, 'topics'))) {
    for (const { level, sections, quiz } of read(`topics/${f}`).levels as Any[]) {
      for (const s of sections)
        for (const b of s.blocks as Any[]) {
          if (b.type === 'examples') for (const e of b.items) add(e.ja, 'sentence', level)
          if (b.type === 'terms') for (const e of b.items) add(e.ja, 'word', level)
          if (b.type === 'pairs') for (const e of b.items) for (const w of [e.a, e.b]) add(w.ja, 'word', level)
          if (b.type === 'dialogue') for (const l of b.lines) add(l.ja, 'sentence', level)
          if (b.type === 'pitch') for (const e of b.items) {
            const markup = wordFurigana(e.word, e.reading)
            add(markup, 'word', level)
            out.get('N' + markup)!.accent = e.accent
          }
        }
      for (const s of [...sections, { quiz }]) for (const q of (s.quiz ?? []) as Any[]) add(q.hear, 'word', level)
    }
  }
  const kana = read('kana.json')
  for (const g of kana.groups) for (const script of ['hiragana', 'katakana'] as const) for (const e of examplesFor(g.id, g.examples, script)) add(e.ja, 'word', 'N5')
  for (const script of ['hiragana', 'katakana'] as const) for (const k of kanaList(script)) add(k.char, 'word', 'N5')
  for (const level of ['N5', 'N4'] as const) for (const kind of NUMBER_KINDS) for (const n of heardNumbers(kind, level)) add(n.spoken, 'word', level)
  return [...out.values()]
}
