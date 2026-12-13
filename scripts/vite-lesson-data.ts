/**
 * Serves the vocabulary, grammar and kanji data as one small chunk per lesson, plus a light
 * outline per level (ids, lessons, headwords), so a content page loads only what it shows.
 *
 * The published files in src/data stay as they are (tests and scripts read them); the app
 * imports them only through this plugin. A whole level is the union of its lesson chunks, so no
 * data is shipped twice.
 *
 *   import { lessonData } from 'virtual:lesson-data'
 *   lessonData.vocab.n1[3]()   → VocabItem[] of N1 lesson 3
 *   lessonData.outline.n1()    → LevelOutline
 *   lessonData.conj.n1()       → the N1 verbs and adjectives (for the conjugation drill)
 *
 *   lessonData.search.n1()     → the N1 search index (src/lib/search.ts)
 *
 * The conjugation chunks repeat the verbs and adjectives of the lesson chunks: the drill would otherwise wait for
 * a whole level's words (twice the size) to use half of them. The search index repeats what a search matches on,
 * so the Search page loads five small files instead of every lesson.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import type { GrammarPoint, Kanji, Level, Localized, VocabItem } from '../src/data/schema.ts'
import { expandGrammar, expandKanji, expandVocab, type CheckedFile, type Lookup } from '../src/lib/checked.ts'
import { searchDocs, type TopicSource } from '../src/lib/search.ts'

const ID = 'virtual:lesson-data'
const RESOLVED = '\0' + ID
const LEVELS = ['n5', 'n4', 'n3', 'n2', 'n1'] as const
type Kind = 'vocab' | 'grammar' | 'kanji' | 'strokes'

interface Lessoned {
  id: string
  lesson: number
}

const withChecked = <T extends object, S>(item: T, stored: S | undefined, expand: (s: S) => unknown): T => (stored ? { ...item, checked: expand(stored) } : item)

export function lessonData(root: string): Plugin {
  const dataDir = join(root, 'src', 'data')
  const file = (kind: string, lv: string) => join(dataDir, kind, `${lv}.json`)
  // Hundreds of lesson modules read the same few files: parse each once (again only when it changes).
  const cache = new Map<string, { mtime: number; data: unknown }>()
  const read = <T>(path: string, watch: (p: string) => void): T | null => {
    if (!existsSync(path)) return null
    watch(path)
    const mtime = statSync(path).mtimeMs
    const hit = cache.get(path)
    if (hit?.mtime === mtime) return hit.data as T
    const data = JSON.parse(readFileSync(path, 'utf8')) as T
    cache.set(path, { mtime, data })
    return data
  }
  const level = (lv: string, watch: (p: string) => void) => {
    const vocab = read<(Lessoned & { word: string })[]>(file('vocab', lv), watch) ?? []
    const grammarFile = read<{ lessons: unknown[]; points: (Lessoned & { pattern: string; meaning: unknown })[] }>(file('grammar', lv), watch)
    const kanjiFile = read<{ kanji: (Lessoned & { char: string })[]; falseFriends: unknown[] }>(file('kanji', lv), watch)
    const strokes = read<Record<string, unknown>>(file('strokes', lv), watch) ?? {}
    const reading = read<{ passages: { id: string; format: string; title: unknown }[]; cloze: { id: string; title: unknown }[] }>(file('reading', lv), watch)
    const listening = read<{ items: { id: string; format: string; title: unknown }[] }>(file('listening', lv), watch)
    return { vocab, grammarFile, kanjiFile, strokes, reading, listening }
  }
  // Topics with sections at a level; the topic page itself at its easiest level.
  const topicsAt = (level: Level, watch: (p: string) => void): TopicSource[] => {
    const index = read<{ id: string; ja?: string; title: Localized }[]>(join(dataDir, 'topics.json'), watch) ?? []
    const dir = join(dataDir, 'topics')
    const out: TopicSource[] = []
    for (const name of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
      const file = read<{ id: string; levels: { level: Level; sections: { id: string; title: Localized }[] }[] }>(join(dir, name), watch)
      if (!file) continue
      const at = file.levels.find((l) => l.level === level)
      if (!at) continue
      const first = LEVELS.find((lv) => file.levels.some((l) => l.level === lv.toUpperCase()))
      const meta = index.find((t) => t.id === file.id)
      out.push({
        id: file.id,
        level,
        ...(meta && first === level.toLowerCase() ? { page: { ja: meta.ja, title: meta.title } } : {}),
        sections: at.sections.map(({ id, title }) => ({ id, title })),
      })
    }
    return out
  }
  // The judged wrong options go out with the item they belong to, as text: they may be words of another lesson.
  const checkedOf = (lv: string, watch: (p: string) => void) => {
    const all = LEVELS.map((l) => level(l, watch))
    const byId = <T,>(xs: unknown[]) => new Map((xs as ({ id: string } & T)[]).map((x) => [x.id, x as T]))
    const of: Lookup = {
      vocab: byId<VocabItem>(all.flatMap((d) => d.vocab)),
      grammar: byId<GrammarPoint>(all.flatMap((d) => d.grammarFile?.points ?? [])),
      kanji: byId<Kanji>(all.flatMap((d) => d.kanjiFile?.kanji ?? [])),
    }
    const stored = read<CheckedFile>(file('checked', lv), watch) ?? { vocab: {}, grammar: {}, kanji: {} }
    return { of, file: stored }
  }
  const lessonsOf = (items: Lessoned[]) => [...new Set(items.map((i) => i.lesson))].sort((a, b) => a - b)
  // JSON.parse of a string literal is parsed faster than the same data as an object literal.
  const json = (value: unknown) => `export default JSON.parse(${JSON.stringify(JSON.stringify(value))})\n`

  return {
    name: 'lesson-data',
    resolveId(id) {
      if (id === ID || id.startsWith(ID + '/')) return '\0' + id
    },
    load(id) {
      if (!id.startsWith(RESOLVED)) return
      const watch = (p: string) => this.addWatchFile(p)
      if (id === RESOLVED) {
        // The index: a loader per level and lesson.
        const out: string[] = []
        const map = (kind: Kind, get: (lv: string) => number[]) =>
          `  ${kind}: {\n` +
          LEVELS.map((lv) => `    ${lv}: {${get(lv).map((n) => ` ${n}: () => import('${ID}/${kind}/${lv}/${n}').then((m) => m.default)`).join(',')} },`).join('\n') +
          '\n  },'
        const data = Object.fromEntries(LEVELS.map((lv) => [lv, level(lv, watch)]))
        out.push('export const lessonData = {')
        out.push(map('vocab', (lv) => lessonsOf(data[lv].vocab)))
        out.push(map('grammar', (lv) => lessonsOf(data[lv].grammarFile?.points ?? [])))
        out.push(map('kanji', (lv) => lessonsOf(data[lv].kanjiFile?.kanji ?? [])))
        out.push(map('strokes', (lv) => lessonsOf(data[lv].kanjiFile?.kanji ?? [])))
        out.push(`  outline: {\n${LEVELS.map((lv) => `    ${lv}: () => import('${ID}/outline/${lv}').then((m) => m.default),`).join('\n')}\n  },`)
        out.push(`  conj: {\n${LEVELS.map((lv) => `    ${lv}: () => import('${ID}/conj/${lv}').then((m) => m.default),`).join('\n')}\n  },`)
        out.push(`  search: {\n${LEVELS.map((lv) => `    ${lv}: () => import('${ID}/search/${lv}').then((m) => m.default),`).join('\n')}\n  },`)
        out.push('}')
        return out.join('\n') + '\n'
      }
      const [kind, lv, n] = id.slice(RESOLVED.length + 1).split('/')
      const d = level(lv, watch)
      const lesson = Number(n)
      const checked = kind === 'vocab' || kind === 'grammar' || kind === 'kanji' ? checkedOf(lv, watch) : undefined
      switch (kind) {
        case 'vocab':
          return json(d.vocab.filter((v) => v.lesson === lesson).map((v) => withChecked(v, checked!.file.vocab[v.id], (s) => expandVocab(v as unknown as VocabItem, s, checked!.of))))
        case 'grammar':
          return json((d.grammarFile?.points ?? []).filter((p) => p.lesson === lesson).map((p) => withChecked(p, checked!.file.grammar[p.id], (s) => expandGrammar(s, checked!.of))))
        case 'kanji':
          return json((d.kanjiFile?.kanji ?? []).filter((k) => k.lesson === lesson).map((k) => withChecked(k, checked!.file.kanji[k.id], (s) => expandKanji(s, checked!.of))))
        case 'strokes': {
          const chars = (d.kanjiFile?.kanji ?? []).filter((k) => k.lesson === lesson).map((k) => k.char)
          return json(Object.fromEntries(chars.filter((c) => c in d.strokes).map((c) => [c, d.strokes[c]])))
        }
        case 'search': {
          const level = lv.toUpperCase() as Level
          return json(
            searchDocs({
              vocab: d.vocab as unknown as VocabItem[],
              grammar: (d.grammarFile?.points ?? []) as unknown as GrammarPoint[],
              kanji: (d.kanjiFile?.kanji ?? []) as unknown as Kanji[],
              topics: topicsAt(level, watch),
            }).map(({ level: _level, ...doc }) => doc),
          )
        }
        case 'conj':
          // Words that can be conjugated: a verb group or an adjective type (the drill picks from these).
          return json(d.vocab.filter((v) => 'verbGroup' in v || 'adjType' in v))
        case 'outline':
          return json({
            vocab: d.vocab.map(({ id, lesson, word }) => ({ id, lesson, word })),
            grammarLessons: d.grammarFile?.lessons ?? [],
            grammar: (d.grammarFile?.points ?? []).map(({ id, lesson, pattern, meaning }) => ({ id, lesson, pattern, meaning })),
            kanji: (d.kanjiFile?.kanji ?? []).map(({ id, lesson, char }) => ({ id, lesson, char })),
            falseFriends: d.kanjiFile?.falseFriends ?? [],
            reading: d.reading && {
              passages: d.reading.passages.map(({ id, format, title }) => ({ id, format, title })),
              cloze: d.reading.cloze.map(({ id, title }) => ({ id, title })),
            },
            listening: (d.listening?.items ?? []).map(({ id, format, title }) => ({ id, format, title })),
          })
      }
      throw new Error(`lesson-data: unknown module ${id}`)
    },
  }
}
