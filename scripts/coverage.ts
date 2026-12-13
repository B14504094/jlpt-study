/**
 * npm run coverage
 *
 * Prints, for every module of the course and every level, how much content the
 * built data under src/data holds, and fails when a level marked finished in
 * content/levels.json has an empty module (or not enough content for its mock exam).
 *
 *   npm run coverage            table in the terminal
 *   npm run coverage -- --md    the same table as Markdown
 */
import { join } from 'node:path'
import { CONTENT, DATA, existsSync, lower, readJson } from './lib/paths.ts'
import { doneLevels } from './lib/manifest.ts'
import {
  ITEM_TYPES,
  LEVELS,
  LISTENING_FORMATS_BY_LEVEL,
  READING_FORMATS_BY_LEVEL,
  type CheckpointData,
  type GrammarFile,
  type Guide,
  type ItemType,
  type KanjiFile,
  type Level,
  type ListeningFile,
  type PathFile,
  type ReadingFile,
  type TopicFile,
  type TopicIndex,
  type VocabItem,
} from '../src/data/schema.ts'
import { kanaCount } from '../src/lib/kanaChart.ts'
import type { CheckedFile, CheckedVocab } from '../src/lib/checked.ts'
import { LISTENING_FORMAT, PASSAGE_FORMAT, mockSupply } from '../src/lib/mock.ts'

const markdown = process.argv.includes('--md')
const optional = <T>(file: string): T | undefined => (existsSync(file) ? readJson<T>(file) : undefined)

/** One cell: a short description, and whether the module has what it needs. Undefined = not part of this level. */
type Cell = { text: string; ok: boolean } | undefined
interface Row {
  module: string
  cells: Record<Level, Cell>
}

const topicIndex = readJson<TopicIndex>(join(CONTENT, 'topics', 'index.json'))
const guide = optional<Guide>(join(DATA, 'guide.json'))
const kanaReady = existsSync(join(DATA, 'kana.json')) && existsSync(join(DATA, 'strokes', 'kana.json'))

const data = new Map(
  LEVELS.map((level) => {
    const lv = lower(level as Level)
    const grammar = optional<GrammarFile>(join(DATA, 'grammar', `${lv}.json`))
    // A mock exam can only use words with judged options, so the words are counted with their option sets.
    const sets = optional<CheckedFile>(join(DATA, 'checked', `${lv}.json`))?.vocab ?? {}
    return [
      level as Level,
      {
        vocab: (optional<VocabItem[]>(join(DATA, 'vocab', `${lv}.json`)) ?? []).map((v): VocabItem => (sets[v.id] ? { ...v, checked: sets[v.id] as unknown as CheckedVocab } : v)),
        grammar,
        checkpoint: optional<CheckpointData>(join(DATA, 'checkpoint', `${lv}.json`)) ?? null,
        kanji: optional<KanjiFile>(join(DATA, 'kanji', `${lv}.json`)),
        reading: optional<ReadingFile>(join(DATA, 'reading', `${lv}.json`)) ?? null,
        listening: optional<ListeningFile>(join(DATA, 'listening', `${lv}.json`))?.items ?? [],
        path: optional<PathFile>(join(DATA, 'path', `${lv}.json`)),
      },
    ]
  }),
)
const topicFiles = new Map(topicIndex.map((t) => [t.id, optional<TopicFile>(join(DATA, 'topics', `${t.id}.json`))]))

const count = (n: number, label: string): Cell => ({ text: n ? `${n} ${label}` : '0', ok: n > 0 })
const row = (module: string, cell: (level: Level) => Cell): Row => ({
  module,
  cells: Object.fromEntries(LEVELS.map((l) => [l, cell(l as Level)])) as Record<Level, Cell>,
})
/** "short 4 · medium 3"; not ok when a required format has nothing. */
const formats = (required: readonly string[], have: Record<string, number>): Cell => ({
  text: required.map((f) => `${f} ${have[f] ?? 0}`).join(' · '),
  ok: required.every((f) => (have[f] ?? 0) > 0),
})
const tally = (keys: string[]) => keys.reduce<Record<string, number>>((m, k) => ({ ...m, [k]: (m[k] ?? 0) + 1 }), {})

function topicRow(id: string): Row {
  const t = topicIndex.find((x) => x.id === id)!
  return row(`${t.module}. ${t.title.en}`, (level) => {
    if (!t.levels.includes(level)) return undefined
    const l = topicFiles.get(t.id)?.levels.find((x) => x.level === level)
    if (!l) return { text: '0', ok: false }
    const quiz = l.sections.reduce((n, s) => n + s.quiz.length, 0)
    return { text: `${l.sections.length} sections · ${quiz} quiz`, ok: l.sections.length > 0 && quiz > 0 }
  })
}

const foundations = topicIndex.filter((t) => t.group === 'foundations').map((t) => t.id)
const rows: Row[] = [
  row('1. Kana', (level) => (level === 'N5' ? (kanaReady ? count(kanaCount(), 'kana') : { text: '0', ok: false }) : undefined)),
  ...foundations.map(topicRow),
  row('4. Kanji', (level) => {
    const k = data.get(level)!.kanji
    return k ? { text: `${k.kanji.length} (${k.kanji.reduce((m, x) => Math.max(m, x.lesson), 0)} lessons)`, ok: k.kanji.length > 0 } : { text: '0', ok: false }
  }),
  row('Vocabulary', (level) => {
    const v = data.get(level)!.vocab
    return { text: v.length ? `${v.length} (${v.reduce((m, x) => Math.max(m, x.lesson), 0)} lessons)` : '0', ok: v.length > 0 }
  }),
  row('Grammar', (level) => {
    const g = data.get(level)!.grammar
    return { text: g ? `${g.points.length} (${g.lessons.length} lessons)` : '0', ok: (g?.points.length ?? 0) > 0 }
  }),
  row('5. Conjugation', (level) => {
    const v = data.get(level)!.vocab
    const verbs = v.filter((x) => x.verbGroup !== undefined).length
    const adjectives = v.filter((x) => x.adjType !== undefined).length
    return { text: `${verbs} verbs · ${adjectives} adj.`, ok: verbs + adjectives > 0 }
  }),
  ...topicIndex.filter((t) => t.group !== 'foundations').map((t) => topicRow(t.id)),
  row('14. Reading', (level) => {
    const r = data.get(level)!.reading
    const have = tally([...(r?.passages.map((p) => p.format) ?? []), ...(r?.cloze.map(() => 'cloze') ?? [])])
    return formats([...READING_FORMATS_BY_LEVEL[level], 'cloze'], have)
  }),
  row('15. Listening', (level) => formats(LISTENING_FORMATS_BY_LEVEL[level], tally(data.get(level)!.listening.map((i) => i.format)))),
  row('16. JLPT guide', (level) => {
    const g = guide?.levels.find((l) => l.level === level)
    if (!guide || !g) return { text: '0', ok: false }
    const types = guide.itemTypes.filter((t) => t.levels.includes(level))
    return { text: `${g.sections.length} sections · ${types.length} item types`, ok: types.every((t) => t.strategy.length > 0) }
  }),
  row('17. Mock exam', (level) => {
    const blueprint = guide?.levels.find((l) => l.level === level)?.mock
    if (!blueprint) return { text: '0', ok: false }
    const d = data.get(level)!
    const supply = mockSupply({ level, vocab: d.vocab, grammar: d.grammar?.points ?? [], checkpoint: d.checkpoint, reading: d.reading, listening: d.listening })
    const types = ITEM_TYPES.filter((t) => (blueprint[t] ?? 0) > 0)
    const short = types.filter((t) => supply[t] < blueprint[t]!)
    const units = (t: ItemType) => (PASSAGE_FORMAT[t] ? 'passages' : LISTENING_FORMAT[t] ? 'items' : 'questions')
    if (short.length === types.length) return { text: '0', ok: false }
    if (short.length) {
      const listed = short.slice(0, 3).map((t) => `${t} ${supply[t]}/${blueprint[t]} ${units(t)}`)
      return { text: `missing ${listed.join(', ')}${short.length > 3 ? ` +${short.length - 3} more` : ''}`, ok: false }
    }
    return { text: `${types.length} item types ready`, ok: true }
  }),
  row('18. Study path', (level) => count(data.get(level)!.path?.stages.reduce((n, s) => n + s.steps.length, 0) ?? 0, 'steps')),
  row('Checkpoint', (level) => (data.get(level)!.checkpoint ? { text: 'yes', ok: true } : { text: 'no', ok: false })),
]

// ---------- print ----------
const done = doneLevels()
const head = ['Module', ...LEVELS.map((l) => (done.includes(l as Level) ? `${l} ✓` : l))]
const body = rows.map((r) => [r.module, ...LEVELS.map((l) => r.cells[l as Level]?.text ?? '–')])
const width = (s: string) => [...s].reduce((n, c) => n + (/[ᄀ-￿]/.test(c) ? 2 : 1), 0)
const widths = head.map((_, i) => Math.max(...[head, ...body].map((r) => width(r[i]))))
const pad = (s: string, i: number) => s + ' '.repeat(widths[i] - width(s))
const line = (r: string[]) => (markdown ? `| ${r.join(' | ')} |` : r.map(pad).join('  '))
console.log(line(head))
console.log(markdown ? `|${head.map(() => '---').join('|')}|` : widths.map((w) => '─'.repeat(w)).join('  '))
for (const r of body) console.log(line(r))

const failures = rows.flatMap((r) =>
  done.flatMap((level) => {
    const c = r.cells[level]
    return c && !c.ok ? [`${level} ${r.module}: ${c.text}`] : []
  }),
)
console.log(`\nFinished level phases (content/levels.json): ${done.join(', ') || 'none'}`)
if (failures.length) {
  console.error(`✗ ${failures.length} module(s) of a finished level are empty or incomplete:`)
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('✓ every module of every finished level has content')
