/**
 * Serves the vocabulary, grammar, kanji and strokes in packs, files of several lessons each, plus a light
 * outline per level (ids, lessons, headwords), so a content page loads only a small part of its level.
 *
 * A file per lesson made 1,700 files: a mock exam asked for 444 of them and the placement test for 910, more than
 * GitHub Pages serves to one visitor at once (429). LESSONS_PER_FILE says how many lessons share a file.
 *
 * The published files in src/data stay as they are (tests and scripts read them); the app
 * loads them only through this plugin. Lesson pages, quizzes and the offline copy use the same packs.
 *
 *   import { packs, lessonData } from 'virtual:lesson-data'
 *   packs.vocab.n1             → [first lesson, last lesson, file][]; src/data/packs.ts loads them. A pack is
 *                                { [lesson]: VocabItem[] } (lesson 0: the old words of the level, OldWord[]). In the
 *                                build it is a JSON file, fetched, so that the app sees why one does not come.
 *   packs['vocab-options'].n1  → the judged options of the words of each lesson, by word id, and its written
 *                                questions (src/lib/drills.ts) under `drills`
 *   lessonData.outline.n1()    → LevelOutline
 *   lessonData.titles.n1()     → the names of the N1 grammar lessons, for the links to the steps beside a page
 *   lessonData.conj.n1()       → the N1 verbs and adjectives (for the conjugation drill)
 *
 *   lessonData.search.n1()     → the N1 search index (src/lib/search.ts), which the lists use too
 *   lessonData.folded.n1()     → the kanji readers of Chinese meet in the N1 vocabulary lessons, by lesson
 *   lessonData.drillSteps.n1() → the lessons with written questions about each item, for a review of it
 *
 * The conjugation chunks repeat the verbs and adjectives of the packs: the drill would otherwise wait for
 * a whole level's words (twice the size) to use half of them. The search index repeats what a search matches on
 * and what the word, kanji and grammar lists show, so those pages load one small file per level instead of every lesson. The judged options (src/data/checked) are only
 * needed to practise or test a lesson (src/data/options.ts), so they are apart from what the lesson pages and lists load.
 */
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import { OLD_LESSON, type Drill, type ExtraFile, type GrammarPoint, type Kanji, type KanjiWord, type KanjiWordRest, type Level, type Localized, type NearPoint, type PathFile, type VocabItem } from '../src/data/schema.ts'
import { expandGrammar, expandKanji, expandVocab, type CheckedFile, type Lookup } from '../src/lib/checked.ts'
import type { LessonExtra } from '../src/lib/extra.ts'
import { conjugates } from '../src/lib/conjugates.ts'
import { withoutPlain } from '../src/lib/plainExample.ts'
import { foldKanji, vocabOrder } from '../src/lib/foldedKanji.ts'
import { searchDocs, type TopicSource } from '../src/lib/search.ts'
import { kanjiExtra, laterOf } from './lib/kanjiExtra.ts'

const ID = 'virtual:lesson-data'
const RESOLVED = '\0' + ID
const LEVELS = ['n5', 'n4', 'n3', 'n2', 'n1'] as const
type Code = (typeof LEVELS)[number]

/**
 * How many lessons share a file, for N5 to N1. Chosen by measuring (PROGRESS.md, "Packs"): the lesson pages must open as
 * fast as with a file per lesson, and a quiz on a whole level must stay under 60 files. What a lesson page shows comes
 * in files of 40 to 80 kB (gzipped); what only questions need, in larger ones.
 */
export const LESSONS_PER_FILE = {
  vocab: { n5: 13, n4: 13, n3: 10, n2: 10, n1: 11 },
  grammar: { n5: 4, n4: 4, n3: 3, n2: 3, n1: 3 },
  kanji: { n5: 8, n4: 9, n3: 10, n2: 13, n1: 18 },
  strokes: { n5: 8, n4: 17, n3: 19, n2: 19, n1: 31 },
  'vocab-options': { n5: 20, n4: 19, n3: 22, n2: 23, n1: 23 },
  'grammar-options': { n5: 14, n4: 16, n3: 17, n2: 18, n1: 17 },
  'kanji-options': { n5: 8, n4: 9, n3: 13, n2: 13, n1: 25 },
} as const satisfies Record<string, Record<Code, number>>
export type PackKind = keyof typeof LESSONS_PER_FILE
const PACK_KINDS = Object.keys(LESSONS_PER_FILE) as PackKind[]

/** Lessons 1 to `last` in groups of `per`; a last group of less than a third of that joins the one before it. */
export function packRanges(last: number, per: number): [first: number, last: number][] {
  const out: [number, number][] = []
  for (let n = 1; n <= last; n += per) out.push([n, Math.min(last, n + per - 1)])
  const tail = out.at(-1)
  if (out.length > 1 && tail && tail[1] - tail[0] + 1 < per / 3) {
    out.pop()
    out.at(-1)![1] = last
  }
  return out
}

/**
 * The file name of a chunk of level data, under its level's folder: `n4/search`, `n4/reading`. Undefined for every other
 * chunk.
 */
export function dataChunkName(module: string | null | undefined): string | undefined {
  const own = module?.startsWith(RESOLVED + '/') ? module.slice(RESOLVED.length + 1).split('/') : undefined
  if (own) return `${own[1]}/${own[0]}`
  const file = /[\\/]src[\\/]data[\\/]([\w-]+)[\\/](n[1-5])\.json$/.exec(module ?? '')
  return file ? `${file[2]}/${file[1]}` : undefined
}

interface Lessoned {
  id: string
  lesson: number
}

export function lessonData(root: string): Plugin {
  const dataDir = join(root, 'src', 'data')
  let build = false
  let base = '/'
  /** The packs of the build: kind → level → [first lesson, last lesson, hash]. */
  const table: Partial<Record<PackKind, Partial<Record<Code, [number, number, string][]>>>> = {}
  const file = (kind: string, lv: string) => join(dataDir, kind, `${lv}.json`)
  // Many modules read the same few files: parse each once (again only when it changes).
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
    // More sentences and short talks for practice, with their lessons.
    const extra = read<ExtraFile>(file('extra', lv), watch) ?? { sentences: [], dialogues: [] }
    const path = read<PathFile>(file('path', lv), watch)
    return { vocab, old, grammarFile, kanjiFile, strokes, reading, listening, drills, extra, path }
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
  /** A word as the kanji pages show it. */
  const shortWord = (v: VocabItem): KanjiWord => ({ id: v.id, level: v.level, lesson: v.lesson, word: v.word, reading: v.reading, meanings: v.meanings, ...(v.alt?.length ? { alt: v.alt } : {}), ...(v.zh ? { zh: v.zh } : {}) })
  const storedWord = (v: Pick<VocabItem, 'id' | 'level'>, watch: (p: string) => void) => read<CheckedFile>(file('checked', v.level.toLowerCase()), watch)?.vocab[v.id]
  /** The level's words with their judged readings, and those of the easier ones (for scripts/lib/kanjiExtra.ts). */
  const kanjiSources = (lv: Code, watch: (p: string) => void) =>
    LEVELS.slice(0, LEVELS.indexOf(lv) + 1).map((l) => {
      const d = level(l, watch)
      const vocab = (d.vocab as unknown as VocabItem[]).map((v) => {
        const kr = storedWord(v, watch)?.kr
        return { ...v, checked: kr && { m: [], kr } }
      })
      return { level: l.toUpperCase() as Level, vocab, grammar: d.grammarFile?.points ?? [], path: d.path, extra: d.extra }
    })
  const lessonsOf = (items: Lessoned[]) => [...new Set(items.map((i) => i.lesson))].sort((a, b) => a - b)

  /** The packs of a kind: the lessons are numbered from 1 without gaps (`npm run validate` checks it). */
  const rangesOf = (kind: PackKind, lv: Code, d: ReturnType<typeof level>): [number, number][] => {
    const what = kind.split('-')[0]
    const items: Lessoned[] = what === 'vocab' ? d.vocab : what === 'grammar' ? (d.grammarFile?.points ?? []) : (d.kanjiFile?.kanji ?? [])
    const lessons = lessonsOf(items)
    if (lessons.some((n, i) => n !== i + 1)) throw new Error(`lesson-data: the ${what} lessons of ${lv} are not numbered 1, 2, 3 …`)
    // The old words are on a page of their own, and in no quiz.
    return [...(kind === 'vocab' && d.old.length ? [[OLD_LESSON, OLD_LESSON] as [number, number]] : []), ...packRanges(lessons.length, LESSONS_PER_FILE[kind][lv])]
  }

  /** `extra`: the lesson's further sentences and talk (src/lib/extra.ts), and what those that wait for a later lesson wait for. */
  const extraOf = (d: ReturnType<typeof level>, step: string, own: readonly { id: string }[]): { extra?: LessonExtra } => {
    const ids = new Set(own.map((x) => x.id))
    const sentences = d.extra.sentences.filter((s) => ids.has(s.item))
    const dialogues = d.extra.dialogues.filter((x) => x.lesson === step)
    if (!sentences.length && !dialogues.length) return {}
    const later = laterOf({ vocab: d.vocab as unknown as VocabItem[], grammar: d.grammarFile?.points ?? [], path: d.path }, [...sentences, ...dialogues].map((x) => x.step), step)
    return { extra: { sentences, dialogues, ...(later && { later }) } }
  }

  /** { lesson: its data } for the lessons of one file. */
  const packOf = (kind: PackKind, lv: Code, first: number, last: number, watch: (p: string) => void): Record<number, unknown> => {
    const d = level(lv, watch)
    const c = kind.includes('-') || kind === 'kanji' ? checkedOf(lv, watch) : undefined
    const vocab = d.vocab as unknown as VocabItem[]
    const points = (d.grammarFile?.points ?? []) as unknown as GrammarPoint[]
    const kanji = (d.kanjiFile?.kanji ?? []) as unknown as Kanji[]
    const sources = kind === 'kanji-options' ? kanjiSources(lv, watch) : []
    // { id: options } of the lesson's items that have any, and its written questions; `others`: the words and points of
    // other lessons that those are about (shown with the answer), whole, so that a quiz does not load their lessons.
    const options = <T extends Lessoned & { id: string }, S>(lesson: number, items: readonly T[], stored: Record<string, S>, expand: (item: T, s: S) => unknown) => {
      const own = items.filter((x) => x.lesson === lesson)
      const drills = d.drills.filter((x) => x.step === `${kind.split('-')[0]}:${lesson}`)
      const about = [...new Set(drills.map((x) => x.items[0]))].filter((id) => !own.some((x) => x.id === id))
      const others = about.flatMap((id) => c!.of.vocab.get(id) ?? c!.of.grammar.get(id) ?? [])
      return {
        ...Object.fromEntries(own.filter((x) => stored[x.id]).map((x) => [x.id, expand(x, stored[x.id])])),
        ...(drills.length ? { drills, others } : {}),
        ...extraOf(d, `${kind.split('-')[0]}:${lesson}`, own),
      }
    }
    const one = (lesson: number): unknown => {
      switch (kind) {
        case 'vocab':
          return ((lesson === OLD_LESSON ? d.old : d.vocab) as unknown as VocabItem[]).filter((v) => v.lesson === lesson).map(withoutPlain)
        case 'grammar':
          // With the names of the similar points of other levels: the page of a point does not load their whole outlines.
          return points
            .filter((p) => p.lesson === lesson)
            .map((p) => {
              const near = p.similar.flatMap((id): NearPoint[] => {
                const q = id.startsWith(`${lv}-`) ? undefined : level(id.slice(0, 2), watch).grammarFile?.points.find((x) => x.id === id)
                return q ? [{ id, pattern: q.pattern, meaning: q.meaning as Localized }] : []
              })
              return near.length ? { ...p, near } : p
            })
        case 'kanji':
          // With the words under each kanji as the kanji pages show them, wherever they are taught, and the word of its
          // missing-kanji question: a page about ten kanji does not load thirty words' lessons.
          return kanji
            .filter((k) => k.lesson === lesson)
            .map((k) => ({
              ...k,
              words: [...new Set([...k.compounds, ...(c!.file.kanji[k.id]?.fill ? [c!.file.kanji[k.id].fill!.v] : [])])].flatMap((id): KanjiWord[] => {
                const v = c!.of.vocab.get(id)
                return v ? [shortWord(v)] : []
              }),
            }))
        case 'strokes':
          return Object.fromEntries(kanji.filter((k) => k.lesson === lesson && k.char in d.strokes).map((k) => [k.char, d.strokes[k.char]]))
        case 'vocab-options':
          return options(lesson, vocab, c!.file.vocab, (v, s) => expandVocab(v, s, c!.of))
        case 'grammar-options': {
          const out = options(lesson, points, c!.file.grammar, (_p, s) => expandGrammar(s, c!.of)) as Record<string, ReturnType<typeof expandGrammar>>
          // The verbs that the lesson's sentences are rewritten with (they are of any lesson before it).
          const verbs = new Set(points.filter((p) => p.lesson === lesson).flatMap((p) => Object.values(out[p.id]?.rewrite ?? {}).map((r) => r.v)))
          return { ...out, ...(verbs.size ? { verbs: [...verbs].flatMap((id) => c!.of.vocab.get(id) ?? []) } : {}) }
        }
        case 'kanji-options': {
          // With what a question on a kanji uses of the words under it, beside what the kanji's pack has of them: they are
          // from up to thirty lessons, of this level and the easier ones. And the other words with it, and more sentences.
          const rest = (id: string): KanjiWordRest | undefined => {
            const v = c!.of.vocab.get(id)
            if (!v) return undefined
            const s = storedWord(v, watch)
            const { kr, kw, kz } = s ? expandVocab(v, s, c!.of) : {}
            return { example: v.example, ...(v.readings && { readings: v.readings }), ...(v.also && { also: v.also }), ...(v.others && { others: v.others }), ...(s && { checked: { m: [], ...(kr && { kr }), ...(kw && { kw }), ...(kz && { kz }) } }) }
          }
          const extra = kanjiExtra(lv.toUpperCase() as Level, lesson, kanji, sources)
          const words: Record<string, KanjiWordRest> = {}
          for (const id of new Set(kanji.filter((k) => k.lesson === lesson).flatMap((k) => k.compounds))) {
            const r = rest(id)
            if (r) words[id] = r
          }
          for (const { id } of extra.words) words[id] = { ...shortWord(c!.of.vocab.get(id)!), ...rest(id)! }
          return { ...options(lesson, kanji, c!.file.kanji, (_k, s) => expandKanji(s, c!.of)), words, extra }
        }
      }
    }
    return Object.fromEntries(Array.from({ length: last - first + 1 }, (_, i) => [first + i, one(first + i)]))
  }
  // JSON.parse of a string literal is parsed faster than the same data as an object literal.
  const json = (value: unknown) => `export default JSON.parse(${JSON.stringify(JSON.stringify(value))})\n`

  /**
   * A lesson page opened by its address asks for the lesson's file at once, not after the app's script has come and run:
   * on a slow phone that makes up for the lessons that come with it. src/lib/loadFile.ts takes over the request.
   */
  const early = (outlines: Partial<Record<string, string>>) => `
      // The file of the lesson in the address (scripts/vite-lesson-data.ts).
      try {
        var packs = ${JSON.stringify(Object.fromEntries((['vocab', 'grammar', 'kanji'] as const).map((k) => [k, table[k]])))}
        var m = /^#\\/level\\/N([1-5])\\/(vocab|grammar|kanji)\\/(\\d+)/.exec(location.hash)
        var p = m && packs[m[2]]['n' + m[1]].find((x) => x[0] <= m[3] && m[3] <= x[1])
        if (p) {
          var url = '${base}assets/n' + m[1] + '/' + m[2] + '-' + p.join('-') + '.json'
          window.early = { [url]: fetch(url) }
          window.early[url].catch(() => {})
        }
        m = /^#\\/(?:word|grammar|kanji)\\/(n[1-5])-/.exec(location.hash)
        if (m) {
          var link = document.createElement('link')
          link.rel = 'modulepreload'
          link.href = '${base}' + ${JSON.stringify(outlines)}[m[1]]
          document.head.append(link)
        }
      } catch (e) {}
    `

  return {
    name: 'lesson-data',
    transformIndexHtml: {
      order: 'post',
      handler: (_html, { bundle }) => {
        const outlines = Object.keys(bundle ?? {}).flatMap((f) => (/^assets\/(n[1-5])\/outline-/.test(f) ? [[f.slice(7, 9), f]] : []))
        return bundle ? [{ tag: 'script', children: early(Object.fromEntries(outlines)), injectTo: 'head-prepend' as const }] : []
      },
    },
    configResolved(config) {
      build = config.command === 'build'
      base = config.base
    },
    resolveId(id) {
      if (id === ID || id.startsWith(ID + '/')) return '\0' + id
    },
    load(id) {
      if (!id.startsWith(RESOLVED)) return
      const watch = (p: string) => this.addWatchFile(p)
      if (id === RESOLVED) {
        // The index: the packs of each kind and level, and a loader for each of the other files.
        const out: string[] = []
        out.push('export const packs = {')
        for (const kind of PACK_KINDS) {
          out.push(`  '${kind}': {`)
          for (const lv of LEVELS) {
            const files = rangesOf(kind, lv, level(lv, watch)).map(([first, last]) => {
              const range = `${first}-${last}`
              if (!build) return `[${first}, ${last}, () => import('${ID}/${kind}/${lv}/${range}').then((m) => m.default)]`
              const source = JSON.stringify(packOf(kind, lv, first, last, watch))
              const hash = BigInt('0x' + createHash('sha256').update(source).digest('hex')).toString(36).slice(0, 8)
              this.emitFile({ type: 'asset', fileName: `assets/${lv}/${kind}-${range}-${hash}.json`, source })
              ;((table[kind] ??= {})[lv] ??= []).push([first, last, hash])
              return `[${first}, ${last}, '${hash}']`
            })
            out.push(`    ${lv}: [${files.join(', ')}],`)
          }
          out.push('  },')
        }
        out.push('}')
        out.push('export const lessonData = {')
        out.push(`  outline: {\n${LEVELS.map((lv) => `    ${lv}: () => import('${ID}/outline/${lv}').then((m) => m.default),`).join('\n')}\n  },`)
        out.push(`  titles: {\n${LEVELS.map((lv) => `    ${lv}: () => import('${ID}/titles/${lv}').then((m) => m.default),`).join('\n')}\n  },`)
        out.push(`  conj: {\n${LEVELS.map((lv) => `    ${lv}: () => import('${ID}/conj/${lv}').then((m) => m.default),`).join('\n')}\n  },`)
        out.push(`  search: {\n${LEVELS.map((lv) => `    ${lv}: () => import('${ID}/search/${lv}').then((m) => m.default),`).join('\n')}\n  },`)
        out.push(`  folded: {\n${LEVELS.map((lv) => `    ${lv}: () => import('${ID}/folded/${lv}').then((m) => m.default),`).join('\n')}\n  },`)
        out.push(`  drillSteps: {\n${LEVELS.map((lv) => `    ${lv}: () => import('${ID}/drill-steps/${lv}').then((m) => m.default),`).join('\n')}\n  },`)
        out.push('}')
        return out.join('\n') + '\n'
      }
      const [kind, lv, range] = id.slice(RESOLVED.length + 1).split('/')
      if (range) {
        const [first, last] = range.split('-').map(Number)
        return json(packOf(kind as PackKind, lv as Code, first, last, watch))
      }
      const d = level(lv, watch)
      switch (kind) {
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
          return json((d.vocab as unknown as VocabItem[]).filter(conjugates).map(withoutPlain))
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
