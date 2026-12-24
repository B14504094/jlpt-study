/**
 * Serves the vocabulary, grammar and kanji data as one small chunk per lesson, plus a light
 * outline per level (ids, lessons, headwords), so a content page loads only what it shows.
 *
 * The published files in src/data stay as they are (tests and scripts read them); the app
 * imports them only through this plugin. A whole level is the union of its lesson chunks, so no
 * data is shipped twice.
 *
 *   import { lessonData } from 'virtual:lesson-data'
 *   lessonData.vocab.n1[3]()   → VocabItem[] of N1 lesson 3 (lesson 0: the old words of the level, OldWord[])
 *   lessonData.outline.n1()    → LevelOutline
 *   lessonData.titles.n1()     → the names of the N1 grammar lessons, for the links to the steps beside a page
 *   lessonData.conj.n1()       → the N1 verbs and adjectives (for the conjugation drill)
 *
 *   lessonData.search.n1()     → the N1 search index (src/lib/search.ts), which the lists use too
 *   lessonData.folded.n1()     → the kanji readers of Chinese meet in the N1 vocabulary lessons, by lesson
 *   lessonData.options.vocab.n1[3]() → the judged options of the words of N1 lesson 3, by word id, and its written
 *                                      questions (src/lib/drills.ts) under `drills`
 *   lessonData.drillSteps.n1() → the lessons with written questions about each item, for a review of it
 *
 * The conjugation chunks repeat the verbs and adjectives of the lesson chunks: the drill would otherwise wait for
 * a whole level's words (twice the size) to use half of them. The search index repeats what a search matches on
 * and what the word, kanji and grammar lists show, so those pages load one small file per level instead of every lesson. The judged options (src/data/checked) are only
 * needed to practise or test a lesson (src/data/options.ts), so they are apart from what the lesson pages and lists load.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import { OLD_LESSON, type Drill, type GrammarPoint, type Kanji, type Level, type Localized, type VocabItem } from '../src/data/schema.ts'
import { expandGrammar, expandKanji, expandVocab, type CheckedFile, type Lookup } from '../src/lib/checked.ts'
import { foldKanji, vocabOrder } from '../src/lib/foldedKanji.ts'
import { searchDocs, type TopicSource } from '../src/lib/search.ts'

const ID = 'virtual:lesson-data'
const RESOLVED = '\0' + ID
const LEVELS = ['n5', 'n4', 'n3', 'n2', 'n1'] as const
type Kind = 'vocab' | 'grammar' | 'kanji' | 'strokes'
const OPTION_KINDS = ['vocab', 'grammar', 'kanji'] as const

/**
 * The file name of a chunk of level data, under its level's folder: `n4/vocab-3`, `n4/vocab-options-3`, `n4/search`,
 * `n4/reading`. Undefined for every other chunk.
 */
export function dataChunkName(module: string | null | undefined): string | undefined {
  const own = module?.startsWith(RESOLVED + '/') ? module.slice(RESOLVED.length + 1).split('/') : undefined
  if (own) return [own[1], own[2] ? `${own[0]}-${own[2]}` : own[0]].join('/')
  const file = /[\\/]src[\\/]data[\\/]([\w-]+)[\\/](n[1-5])\.json$/.exec(module ?? '')
  return file ? `${file[2]}/${file[1]}` : undefined
}

interface Lessoned {
  id: string
  lesson: number
}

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
    // The words people no longer say: lesson 0 of the vocabulary, apart from everything else.
    const old = read<(Lessoned & { word: string })[]>(file('old', lv), watch) ?? []
    // The written questions: each with the lesson it belongs to.
    const drills = read<Drill[]>(file('drills', lv), watch) ?? []
    return { vocab, old, grammarFile, kanjiFile, strokes, reading, listening, drills }
  }
  // Topics with sections at a level; the topic page itself at its easiest level.
  const topicsAt = (level: Level, watch: (p: string) => void): TopicSource[] => {
    const index = read<{ id: string; ja?: string; title: Localized }[]>(join(dataDir, 'topics.json'), watch) ?? []
    const dir = join(dataDir, 'topics')
    const out: TopicSource[] = []
    for (const name of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
      const file = read<{ id: string; levels: { level: Level; sections: { id: string; title: Localized; for?: string }[] }[] }>(join(dir, name), watch)
      if (!file) continue
      const at = file.levels.find((l) => l.level === level)
      if (!at) continue
      const first = LEVELS.find((lv) => file.levels.some((l) => l.level === lv.toUpperCase()))
      const meta = index.find((t) => t.id === file.id)
      out.push({
        id: file.id,
        level,
        ...(meta && first === level.toLowerCase() ? { page: { ja: meta.ja, title: meta.title } } : {}),
        // (A section for one kind of reader only is not on everybody's page.)
        sections: at.sections.filter((s) => !s.for).map(({ id, title }) => ({ id, title })),
      })
    }
    return out
  }
  // The judged wrong options go out as text: they may be words of another lesson.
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
        const map = (kind: Kind, get: (lv: string) => number[], dir: string = kind) =>
          `  ${kind}: {\n` +
          LEVELS.map((lv) => `    ${lv}: {${get(lv).map((n) => ` ${n}: () => import('${ID}/${dir}/${lv}/${n}').then((m) => m.default)`).join(',')} },`).join('\n') +
          '\n  },'
        const data = Object.fromEntries(LEVELS.map((lv) => [lv, level(lv, watch)]))
        out.push('export const lessonData = {')
        out.push(map('vocab', (lv) => lessonsOf([...data[lv].old, ...data[lv].vocab])))
        out.push(map('grammar', (lv) => lessonsOf(data[lv].grammarFile?.points ?? [])))
        out.push(map('kanji', (lv) => lessonsOf(data[lv].kanjiFile?.kanji ?? [])))
        out.push(map('strokes', (lv) => lessonsOf(data[lv].kanjiFile?.kanji ?? [])))
        const lessons = {
          vocab: (lv: string) => lessonsOf(data[lv].vocab),
          grammar: (lv: string) => lessonsOf(data[lv].grammarFile?.points ?? []),
          kanji: (lv: string) => lessonsOf(data[lv].kanjiFile?.kanji ?? []),
        }
        out.push(`  options: {\n${OPTION_KINDS.map((k) => map(k, lessons[k], `${k}-options`)).join('\n')}\n  },`)
        out.push(`  outline: {\n${LEVELS.map((lv) => `    ${lv}: () => import('${ID}/outline/${lv}').then((m) => m.default),`).join('\n')}\n  },`)
        out.push(`  titles: {\n${LEVELS.map((lv) => `    ${lv}: () => import('${ID}/titles/${lv}').then((m) => m.default),`).join('\n')}\n  },`)
        out.push(`  conj: {\n${LEVELS.map((lv) => `    ${lv}: () => import('${ID}/conj/${lv}').then((m) => m.default),`).join('\n')}\n  },`)
        out.push(`  search: {\n${LEVELS.map((lv) => `    ${lv}: () => import('${ID}/search/${lv}').then((m) => m.default),`).join('\n')}\n  },`)
        out.push(`  folded: {\n${LEVELS.map((lv) => `    ${lv}: () => import('${ID}/folded/${lv}').then((m) => m.default),`).join('\n')}\n  },`)
        out.push(`  drillSteps: {\n${LEVELS.map((lv) => `    ${lv}: () => import('${ID}/drill-steps/${lv}').then((m) => m.default),`).join('\n')}\n  },`)
        out.push('}')
        return out.join('\n') + '\n'
      }
      const [kind, lv, n] = id.slice(RESOLVED.length + 1).split('/')
      const d = level(lv, watch)
      const lesson = Number(n)
      // { id: options } of the lesson's items that have any.
      const options = <T extends Lessoned, S>(items: readonly T[], stored: Record<string, S>, expand: (item: T, s: S) => unknown) => {
        const drills = d.drills.filter((x) => x.step === `${kind.split('-')[0]}:${n}`)
        return json({
          ...Object.fromEntries(items.filter((x) => x.lesson === lesson && stored[x.id]).map((x) => [x.id, expand(x, stored[x.id])])),
          ...(drills.length ? { drills } : {}),
        })
      }
      switch (kind) {
        case 'vocab':
          return json((lesson === OLD_LESSON ? d.old : d.vocab).filter((v) => v.lesson === lesson))
        case 'grammar':
          return json((d.grammarFile?.points ?? []).filter((p) => p.lesson === lesson))
        case 'kanji':
          return json((d.kanjiFile?.kanji ?? []).filter((k) => k.lesson === lesson))
        case 'vocab-options': {
          const c = checkedOf(lv, watch)
          return options(d.vocab, c.file.vocab, (v, s) => expandVocab(v as unknown as VocabItem, s, c.of))
        }
        case 'grammar-options': {
          const c = checkedOf(lv, watch)
          return options(d.grammarFile?.points ?? [], c.file.grammar, (_p, s) => expandGrammar(s, c.of))
        }
        case 'kanji-options': {
          const c = checkedOf(lv, watch)
          return options(d.kanjiFile?.kanji ?? [], c.file.kanji, (_k, s) => expandKanji(s, c.of))
        }
        case 'strokes': {
          const chars = (d.kanjiFile?.kanji ?? []).filter((k) => k.lesson === lesson).map((k) => k.char)
          return json(Object.fromEntries(chars.filter((c) => c in d.strokes).map((c) => [c, d.strokes[c]])))
        }
        case 'search': {
          const lvl = lv.toUpperCase() as Level
          return json(
            searchDocs({
              vocab: [...d.vocab, ...d.old] as unknown as VocabItem[],
              grammar: (d.grammarFile?.points ?? []) as unknown as GrammarPoint[],
              kanji: (d.kanjiFile?.kanji ?? []) as unknown as Kanji[],
              topics: topicsAt(lvl, watch),
              kanjiTags: new Map(LEVELS.flatMap((l) => (level(l, watch).kanjiFile?.kanji ?? []) as unknown as Kanji[]).map((k) => [k.char, k.tags])),
            }).map(({ level: _level, ...doc }) => doc),
          )
        }
        case 'folded': {
          // The kanji readers of Chinese meet in the vocabulary lessons of this level (they can be of any level).
          const levels = LEVELS.map((l) => {
            const x = level(l, watch)
            const path = read<Parameters<typeof vocabOrder>[0]>(file('path', l), watch)
            return {
              level: l.toUpperCase() as Level,
              vocab: x.vocab,
              kanji: (x.kanjiFile?.kanji ?? []) as unknown as Kanji[],
              lessons: path ? vocabOrder(path) : lessonsOf(x.vocab),
            }
          })
          return json(foldKanji(levels).get(lv.toUpperCase() as Level))
        }
        case 'drill-steps': {
          const steps: Record<string, string[]> = {}
          for (const x of d.drills) if (!steps[x.items[0]]?.includes(x.step)) (steps[x.items[0]] ??= []).push(x.step)
          return json(steps)
        }
        case 'conj':
          // Words that can be conjugated: a verb group or an adjective type (the drill picks from these).
          return json(d.vocab.filter((v) => 'verbGroup' in v || 'adjType' in v))
        case 'titles':
          return json(d.grammarFile?.lessons ?? [])
        case 'outline':
          return json({
            vocab: d.vocab.map(({ id, lesson, word }) => ({ id, lesson, word })),
            old: d.old.map(({ word }) => word),
            grammarLessons: d.grammarFile?.lessons ?? [],
            grammar: (d.grammarFile?.points ?? []).map(({ id, lesson, pattern, meaning }) => ({ id, lesson, pattern, meaning })),
            kanji: ((d.kanjiFile?.kanji ?? []) as unknown as Kanji[]).map(({ id, lesson, char, tags }) => ({ id, lesson, char, ...(tags.length ? { tags } : {}) })),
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
