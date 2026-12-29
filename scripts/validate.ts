/**
 * npm run validate
 *
 * Checks every data file under src/data with zod plus the content rules
 * (non-empty English/Chinese, Traditional-only characters, furigana that
 * matches its sentence, examples that contain their word/pattern, unique ids),
 * prints a count table per level and exits non-zero on any problem.
 */
import { mainLessons, wordChars } from './lib/kanjiLayout.ts'
import { LABELS_FILE, labelProblems, labelsSchema, readLabels } from './lib/labels.ts'
import { hasKanji, readingOf, stripFurigana } from '../src/lib/furigana.ts'
import { differs, readWithProblems } from '../src/lib/readerPath.ts'
import { basename, join, relative } from 'node:path'
import { pathStepKey } from '../src/lib/path.ts'
import { z } from 'zod'
import { CONTENT, DATA, allJson, existsSync, listJson, readJson } from './lib/paths.ts'
import {
  allQuoteProblems,
  checkpointProblems,
  clozeProblems,
  conjReferenceProblems,
  grammarPointProblems,
  guideProblems,
  kanaNotesProblems,
  kanjiFileProblems,
  tagProblems,
  tenProblems,
  listeningProblems,
  oldWordProblems,
  passageProblems,
  pathProblems,
  quoteProblems,
  sharedSentenceProblems,
  topicIndexProblems,
  topicLevelProblems,
  vocabItemProblems,
  zodProblems,
} from './lib/checks.ts'
import { readdirSync, readFileSync } from 'node:fs'
import { drillProblems, itemsOf, lostWords, placeTexts } from './lib/drills.ts'
import { dialogueProblems, extraText, sentenceProblems } from './lib/extra.ts'
import { computeManifest, levelCounts, sameCounts } from './lib/manifest.ts'
import { readOldWords } from './lib/oldWords.ts'
import { ExamsSchema } from '../src/lib/exams.ts'
import { computeParticles, loadTokenizer, PARTICLES_FILE } from './lib/particles.ts'
import { starProblems } from './lib/starPieces.ts'
import {
  AHEAD_FILE,
  FormDetector,
  GrammarDetector,
  audit,
  buildAhead,
  grammarPoints,
  loadLevel,
  loadTopics,
  taughtProblems,
  vocabWords,
  type AheadContent,
  type FullTokenizer,
  type LevelData, foldedLevels } from './lib/taught.ts'
import { mockTexts, moreTexts, textsToPlace } from './lib/texts.ts'
import { mockShortages, textSetProblems } from './lib/textChecks.ts'
import { WORD_BASELINE_FILE, wordAudit, wordProblems, type WordBaseline } from './lib/taughtWords.ts'
import { judgedProblems, readChecked } from './judge/stored.ts'
import { allSpoken } from './lib/spoken.ts'
import { recordingFile, recordingKey } from '../src/lib/recordings.ts'
import retakes from '../src/data/retakes.json'
import zhTexts from '../src/i18n/zh-Hant.json'
import { freeMarks, freeQuestions, storeMarks } from './lib/freeMarks.ts'
import { checklistProblems, taughtPlaces, type Checklist } from './lib/checklist.ts'
import { topicOrderProblems } from './lib/topicOrder.ts'
import { coverageProblems } from './lib/pool.ts'
import { levelFiles } from '../tests/helpers.ts'
import { wordClassProblems, type Classified } from '../src/lib/wordClass.ts'
import {
  AheadFileSchema,
  CheckpointDataSchema,
  ConjReferenceSchema,
  GrammarFileSchema,
  GuideSchema,
  KanaNotesSchema,
  KanjiFileSchema,
  LEVELS,
  ListeningFileSchema,
  ManifestSchema,
  MockTextsSchema,
  MoreTextsSchema,
  OldWordSchema,
  PathFileSchema,
  ReadingFileSchema,
  StrokeFileSchema,
  TOPICS,
  TopicFileSchema,
  TopicIndexSchema,
  VocabItemSchema,
  type CheckpointData,
  type Drill,
  type ExtraFile,
  type GrammarFile,
  type Guide,
  type KanjiFile,
  type Level,
  type ListeningFile,
  type OldWord,
  type PathFile,
  type ReadingFile,
  type TextSet,
  type TopicFile,
  type TopicIndex,
  type VocabItem,
  FormerPathsSchema,
} from '../src/data/schema.ts'

const problems: string[] = []
const add = (file: string, label: string, list: string[]) => {
  for (const p of list) problems.push(`${file} ${label}: ${p}`)
}

const vocab = new Map<string, VocabItem[]>()
const grammar = new Map<string, GrammarFile>()
const checkpoints = new Map<string, CheckpointData>()
const ids = new Set<string>()
const spellings = new Map<string, string>()

for (const file of listJson(join(DATA, 'vocab'))) {
  const name = `vocab/${basename(file)}`
  const level = basename(file, '.json').toUpperCase()
  const raw = z.array(z.unknown()).safeParse(readJson(file))
  if (!raw.success) {
    problems.push(`${name}: not a JSON array`)
    continue
  }
  const items: VocabItem[] = []
  for (const [i, entry] of raw.data.entries()) {
    const r = VocabItemSchema.safeParse(entry)
    const label = (entry as { id?: string })?.id ?? `#${i}`
    if (!r.success) {
      add(name, label, zodProblems(r.error))
      continue
    }
    const v = r.data
    if (v.level !== level) add(name, label, [`level ${v.level} in file for ${level}`])
    if (ids.has(v.id)) add(name, label, ['duplicate id'])
    ids.add(v.id)
    const key = `${v.word}|${v.reading}`
    if (spellings.has(key)) add(name, label, [`same word and reading as ${spellings.get(key)}`])
    spellings.set(key, v.id)
    add(name, `${label} ${v.word}`, vocabItemProblems(v))
    items.push(v)
  }
  const lessons = [...new Set(items.map((v) => v.lesson))].sort((a, b) => a - b)
  if (lessons.some((l, i) => l !== i + 1)) problems.push(`${name}: lesson numbers are not 1..n`)
  vocab.set(level, items)
}

// ---------- words people no longer say ----------
const oldWords: OldWord[] = []
{
  const listed = readOldWords()
  for (const level of LEVELS) {
    const name = `old/${level.toLowerCase()}.json`
    const file = join(DATA, 'old', `${level.toLowerCase()}.json`)
    const r = z.array(OldWordSchema).safeParse(existsSync(file) ? readJson(file) : [])
    if (!r.success) {
      add(name, '', zodProblems(r.error))
      continue
    }
    add(name, '', oldWordProblems(r.data, listed, level, new Map((vocab.get(level) ?? []).map((v) => [v.id, v]))))
    for (const v of r.data) ids.add(v.id)
    oldWords.push(...r.data)
  }
}

for (const file of listJson(join(DATA, 'grammar'))) {
  const name = `grammar/${basename(file)}`
  const level = basename(file, '.json').toUpperCase()
  const r = GrammarFileSchema.safeParse(readJson(file))
  if (!r.success) {
    add(name, '', zodProblems(r.error))
    continue
  }
  if (r.data.level !== level) problems.push(`${name}: level ${r.data.level} in file for ${level}`)
  for (const p of r.data.points) {
    if (ids.has(p.id)) add(name, p.id, ['duplicate id'])
    ids.add(p.id)
    if (p.level !== level) add(name, p.id, [`level ${p.level} in file for ${level}`])
    if (!r.data.lessons.some((l) => l.lesson === p.lesson)) add(name, p.id, [`lesson ${p.lesson} has no title`])
  }
  grammar.set(level, r.data)
}
for (const [level, file] of grammar) {
  for (const p of file.points) add(`grammar/${level.toLowerCase()}.json`, `${p.id} ${p.pattern}`, grammarPointProblems(p, ids))
}

for (const file of listJson(join(DATA, 'checkpoint'))) {
  const name = `checkpoint/${basename(file)}`
  const level = basename(file, '.json').toUpperCase()
  const r = CheckpointDataSchema.safeParse(readJson(file))
  if (!r.success) {
    add(name, '', zodProblems(r.error))
    continue
  }
  if (r.data.level !== level) problems.push(`${name}: level ${r.data.level} in file for ${level}`)
  add(name, '', checkpointProblems(r.data, ids, new Map([...vocab.values()].flat().map((v) => [v.id, v]))))
  checkpoints.set(level, r.data)
}

// Conjugation reference: explanations for the reference page, the drill and the checkpoints.
const conjBuilt = join(DATA, 'conjugation.json')
const conjSource = join(CONTENT, 'conjugation', 'reference.json')
if (!existsSync(conjBuilt)) problems.push('conjugation.json is missing (run npm run data:merge)')
else {
  const r = ConjReferenceSchema.safeParse(readJson(conjBuilt))
  if (!r.success) add('conjugation.json', '', zodProblems(r.error))
  else {
    add('conjugation.json', '', conjReferenceProblems(r.data, ids))
    if (existsSync(conjSource) && JSON.stringify(readJson(conjSource)) !== JSON.stringify(readJson(conjBuilt))) {
      problems.push('conjugation.json is stale (run npm run data:merge)')
    }
  }
}

// ---------- kanji ----------
const kanjiFiles = new Map<string, KanjiFile>()
const allVocab = new Map([...vocab.values()].flat().map((v) => [v.id, v]))
for (const file of listJson(join(DATA, 'kanji'))) {
  const name = `kanji/${basename(file)}`
  const level = basename(file, '.json').toUpperCase()
  const r = KanjiFileSchema.safeParse(readJson(file))
  if (!r.success) {
    add(name, '', zodProblems(r.error))
    continue
  }
  if (r.data.level !== level) problems.push(`${name}: level ${r.data.level} in file for ${level}`)
  const strokesFile = join(DATA, 'strokes', basename(file))
  const strokes = existsSync(strokesFile) ? StrokeFileSchema.parse(readJson(strokesFile)) : undefined
  add(name, '', kanjiFileProblems(r.data, allVocab, strokes))
  for (const k of r.data.kanji) {
    if (ids.has(k.id)) add(name, k.id, ['duplicate id'])
    ids.add(k.id)
    // Its group for a reader of Chinese agrees with its Taiwan form and with OpenCC (scripts/lib/checks.ts).
    add(name, k.id, tagProblems(k))
  }
  kanjiFiles.set(level, r.data)
}
if (!existsSync(join(DATA, 'strokes', 'kana.json'))) problems.push('strokes/kana.json is missing (run npm run data:strokes)')

// ---------- reading and listening ----------
const readingFiles = new Map<string, ReadingFile>()
for (const file of listJson(join(DATA, 'reading'))) {
  const name = `reading/${basename(file)}`
  const level = basename(file, '.json').toUpperCase() as Level
  const r = ReadingFileSchema.safeParse(readJson(file))
  if (!r.success) {
    add(name, '', zodProblems(r.error))
    continue
  }
  if (r.data.level !== level) problems.push(`${name}: level ${r.data.level} in file for ${level}`)
  for (const p of [...r.data.passages, ...r.data.cloze]) {
    if (ids.has(p.id)) add(name, p.id, ['duplicate id'])
    ids.add(p.id)
  }
  for (const p of r.data.passages) add(name, p.id, passageProblems(p, level))
  for (const c of r.data.cloze) add(name, c.id, clozeProblems(c, level))
  readingFiles.set(level, r.data)
}
const listeningFiles = new Map<string, ListeningFile>()
for (const file of listJson(join(DATA, 'listening'))) {
  const name = `listening/${basename(file)}`
  const level = basename(file, '.json').toUpperCase() as Level
  const r = ListeningFileSchema.safeParse(readJson(file))
  if (!r.success) {
    add(name, '', zodProblems(r.error))
    continue
  }
  if (r.data.level !== level) problems.push(`${name}: level ${r.data.level} in file for ${level}`)
  for (const it of r.data.items) {
    if (ids.has(it.id)) add(name, it.id, ['duplicate id'])
    ids.add(it.id)
    add(name, it.id, listeningProblems(it, level))
  }
  listeningFiles.set(level, r.data)
}

// ---------- texts for the mock exams only, and extra practice ----------
const textSets = new Map<Level, TextSet[]>()
for (const kind of ['mock', 'more'] as const)
  for (const file of listJson(join(DATA, kind))) {
    const name = `${kind}/${basename(file)}`
    const level = basename(file, '.json').toUpperCase() as Level
    const r = (kind === 'mock' ? MockTextsSchema : MoreTextsSchema).safeParse(readJson(file))
    if (!r.success) {
      add(name, '', zodProblems(r.error))
      continue
    }
    if (r.data.level !== level) problems.push(`${name}: level ${r.data.level} in file for ${level}`)
    const sets: TextSet[] = 'sets' in r.data ? r.data.sets : [r.data]
    textSets.set(level, [...(textSets.get(level) ?? []), ...sets])
    for (const s of sets) {
      for (const x of [...s.passages, ...s.cloze, ...s.items]) {
        if (ids.has(x.id)) add(name, x.id, ['duplicate id'])
        ids.add(x.id)
        // Exam texts have ids of their own (xr, xc, xl), so that nothing else can take them for practice.
        if (kind === 'mock' ? !/^n[1-5]-x[rcl]-/.test(x.id) : !/^n[1-5]-(rd|cz|ls)-[1-9]/.test(x.id)) add(name, x.id, [`not an id of ${kind === 'mock' ? 'an exam' : 'extra practice'}`])
      }
      problems.push(...textSetProblems(s, level).map((p) => `${name}: ${p}`))
    }
  }

// ---------- topics ----------
const topicFiles = new Map<string, TopicFile>()
const topicIndexFile = join(DATA, 'topics.json')
if (!existsSync(topicIndexFile)) problems.push('topics.json is missing (run npm run data:merge)')
else {
  const r = TopicIndexSchema.safeParse(readJson(topicIndexFile))
  if (!r.success) add('topics.json', '', zodProblems(r.error))
  else add('topics.json', '', topicIndexProblems(r.data, TOPICS))
  if (JSON.stringify(readJson(topicIndexFile)) !== JSON.stringify(readJson(join(CONTENT, 'topics', 'index.json')))) {
    problems.push('topics.json is stale (run npm run data:merge)')
  }
}
for (const file of listJson(join(DATA, 'topics'))) {
  const name = `topics/${basename(file)}`
  const raw = readJson<TopicFile>(file)
  const r = TopicFileSchema.safeParse(raw)
  if (!r.success) {
    add(name, '', zodProblems(r.error))
    continue
  }
  if (r.data.id !== basename(file, '.json')) problems.push(`${name}: id ${r.data.id} does not match the file name`)
  const sectionIds = new Set<string>()
  for (const l of r.data.levels) {
    add(name, l.level, topicLevelProblems({ topic: r.data.id, level: l.level, sections: l.sections }))
    for (const sec of l.sections) {
      if (sectionIds.has(sec.id)) add(name, l.level, [`section id ${sec.id} is used at two levels`])
      sectionIds.add(sec.id)
      for (const q of sec.quiz) {
        if (ids.has(q.id)) add(name, q.id, ['duplicate id'])
        ids.add(q.id)
      }
    }
    const source = join(CONTENT, 'topics', r.data.id, `${l.level.toLowerCase()}.json`)
    if (!existsSync(source) || JSON.stringify(readJson<{ sections: unknown }>(source).sections) !== JSON.stringify(raw.levels.find((x) => x.level === l.level)?.sections)) {
      problems.push(`${name}: ${l.level} is stale (run npm run data:merge)`)
    }
  }
  topicFiles.set(r.data.id, r.data)
}

// ---------- guide and kana ----------
for (const [built, source, schema, check] of [
  ['guide.json', join(CONTENT, 'guide', 'guide.json'), GuideSchema, guideProblems],
  ['kana.json', join(CONTENT, 'foundations', 'kana.json'), KanaNotesSchema, kanaNotesProblems],
] as const) {
  const file = join(DATA, built)
  if (!existsSync(file)) {
    problems.push(`${built} is missing (run npm run data:merge)`)
    continue
  }
  const r = schema.safeParse(readJson(file))
  if (!r.success) add(built, '', zodProblems(r.error))
  else add(built, '', (check as (v: unknown) => string[])(r.data))
  if (existsSync(source) && JSON.stringify(readJson(source)) !== JSON.stringify(readJson(file))) problems.push(`${built} is stale (run npm run data:merge)`)
}

// ---------- study path ----------
for (const file of listJson(join(DATA, 'path'))) {
  const name = `path/${basename(file)}`
  const level = basename(file, '.json').toUpperCase() as Level
  const r = PathFileSchema.safeParse(readJson(file))
  if (!r.success) {
    add(name, '', zodProblems(r.error))
    continue
  }
  if (r.data.level !== level) problems.push(`${name}: level ${r.data.level} in file for ${level}`)
  // The kanji lessons merged for readers of Chinese (content/path/reader.json): a run of lessons in order.
  add(name, '', readWithProblems(r.data, kanjiFiles.get(level)?.kanji ?? []))
  const reading = readingFiles.get(level)
  add(name, '', pathProblems(r.data, {
    vocabLessons: (vocab.get(level) ?? []).reduce((m, v) => Math.max(m, v.lesson), 0),
    grammarLessons: grammar.get(level)?.lessons.length ?? 0,
    kanjiLessons: mainLessons(kanjiFiles.get(level)?.kanji ?? []),
    topics: TOPICS.filter((t) => topicFiles.get(t)?.levels.some((l) => l.level === level)),
    reading: [...new Set(reading?.passages.map((p) => p.format) ?? []), ...(reading?.cloze.length ? ['cloze'] : [])],
    listening: [...new Set(listeningFiles.get(level)?.items.map((i) => i.format) ?? [])],
    kana: level === 'N5',
    namedVocab: Object.keys(levelCounts(level).vocabNames ?? {}).map(Number),
  }))
}

// Kanji that no word uses are in the optional lessons after the path's, and only they are. A word on the 舊詞 list counts:
// its kanji keeps its lesson, so that no lesson changes its number under saved progress.
{
  const used = wordChars()
  for (const f of kanjiFiles.values()) {
    const last = mainLessons(f.kanji)
    for (const k of f.kanji) {
      if (!!k.extra === used.has(k.char)) problems.push(`kanji ${k.char}: ${k.extra ? 'a word uses it, so it belongs in a lesson of the path' : 'no word uses it, so it belongs in an optional lesson'} (npm run data:merge)`)
      if (k.extra && k.lesson <= last) problems.push(`kanji ${k.char}: an optional kanji in lesson ${k.lesson}, which is on the path`)
    }
  }
}

// Readers of Chinese: every kanji of the path that is the same as in Chinese is in exactly one vocabulary lesson, if a word
// of the lessons is written with it (賦 and 汽 are only in words of the 舊詞 list).
{
  const inWords = new Set([...vocab.values()].flat().flatMap((v) => [...v.word]))
  const inLessons = [...foldedLevels().values()].flatMap((f) => Object.values(f).flat()).map((k) => k.char)
  const want = [...kanjiFiles.values()].flatMap((f) => f.kanji.filter((k) => !differs(k) && !k.extra && inWords.has(k.char)).map((k) => k.char))
  const once = new Set(inLessons)
  if (once.size !== inLessons.length) problems.push('kanji in vocabulary lessons (src/lib/foldedKanji.ts): a kanji is in two lessons')
  for (const c of want) if (!once.has(c)) problems.push(`kanji ${c}: the same as in Chinese, but in no vocabulary lesson (src/lib/foldedKanji.ts)`)
}

// content/vocab/false-friends.json: words that mislead a reader of Chinese, id → the word (for people to read).
{
  const words = new Map([...vocab.values()].flat().map((v) => [v.id, v]))
  for (const [id, word] of Object.entries(readJson<Record<string, string>>(join(CONTENT, 'vocab', 'false-friends.json')))) {
    const v = words.get(id)
    if (v?.word !== word) problems.push(`vocab/false-friends.json: ${id} is ${v?.word ?? 'no word'}, not ${word}`)
    else if (v.zh !== 'false') problems.push(`vocab/false-friends.json: ${word} has no false-friend mark (npm run data:merge)`)
  }
}

// An explained false friend (content/kanji/<level>/notes.json) is a word of the app, with the badge.
{
  // (Or a word people no longer say: 汽車.)
  const badged = new Set([...[...vocab.values()].flat(), ...oldWords].filter((v) => v.zh === 'false').map((v) => `${stripFurigana(v.word)}|${v.reading}`))
  for (const [l, f] of kanjiFiles)
    for (const { ja } of f.falseFriends)
      if (!badged.has(`${stripFurigana(ja)}|${readingOf(ja)}`)) problems.push(`kanji/${l} falseFriends: ${stripFurigana(ja)} is no vocabulary word with the false-friend mark`)
}

// content/vocab/readings.json: other accepted readings, keyed by an existing vocabulary id.
{
  const file = join(CONTENT, 'vocab', 'readings.json')
  if (existsSync(file)) {
    const ids = new Set([...vocab.values()].flat().map((v) => v.id))
    const parsed = z.record(z.string(), z.array(z.string().regex(/^[ぁ-ゟー]+$/, 'not hiragana')).min(1)).safeParse(readJson(file))
    if (!parsed.success) add('content/vocab/readings.json', '', zodProblems(parsed.error))
    else for (const id of Object.keys(parsed.data)) if (!ids.has(id)) add('content/vocab/readings.json', id, ['unknown vocabulary id'])
  }
  // content/vocab/typed.json (judged): what else is right when the word is typed, and what belongs to another word.
  {
    const words = new Map([...vocab.values()].flat().map((v) => [v.id, v]))
    const kana = z.array(z.string().regex(/^[ぁ-ゟー]+$/, 'not hiragana')).min(1)
    const parsed = z.record(z.string(), z.strictObject({ also: kana.optional(), others: kana.optional() })).safeParse(readJson(join(CONTENT, 'vocab', 'typed.json')))
    if (!parsed.success) add('content/vocab/typed.json', '', zodProblems(parsed.error))
    else {
      for (const [id, { also = [], others = [] }] of Object.entries(parsed.data)) {
        const v = words.get(id)
        if (!v) add('content/vocab/typed.json', id, ['unknown vocabulary id'])
        else {
          const twice = [v.reading.replace(/〜/g, ''), ...(v.readings ?? []), ...also, ...others].filter((r, i, all) => all.indexOf(r) !== i)
          if (twice.length) add('content/vocab/typed.json', id, [`${v.word}: ${twice.join('、')} is there twice`])
        }
      }
      // Two words written the same way: is the reading of the other one right as well, or is it another word? Judged, never guessed.
      for (const v of words.values()) {
        const known = [...(parsed.data[v.id]?.also ?? []), ...(parsed.data[v.id]?.others ?? [])]
        const open = hasKanji(v.word) ? (v.homographs ?? []).filter((r) => !known.includes(r)) : []
        if (open.length) add('content/vocab/typed.json', v.id, [`${v.word}（${v.reading}）: is ${open.join('、')} right too when it is typed, or another word? (scripts/judge/PROMPT-TYPED.md)`])
      }
    }
    for (const [id, markups] of Object.entries(readJson<Record<string, string[]>>(join(CONTENT, 'vocab', 'after.json'))))
      if (!words.get(id)?.after || markups.some((m) => readingOf(m) === stripFurigana(m))) add('content/vocab/after.json', id, ['unknown vocabulary id, or an example without furigana'])
  }
  // content/vocab/labels.json (judged): nouns that are not する verbs, verbs that are only 自動詞 or only 他動詞.
  {
    const parsed = labelsSchema.safeParse(readLabels())
    if (!parsed.success) add(LABELS_FILE, '', zodProblems(parsed.error))
    else {
      const wrong = labelProblems([...[...vocab.values()].flat(), ...oldWords], parsed.data)
      if (wrong.length) add(LABELS_FILE, '', wrong)
    }
  }
  const spellingsFile = join(CONTENT, 'vocab', 'spellings.json')
  if (existsSync(spellingsFile)) {
    const ids = new Set([...vocab.values()].flat().map((v) => v.id))
    const parsed = z.record(z.string(), z.array(z.string().min(1)).min(1)).safeParse(readJson(spellingsFile))
    if (!parsed.success) add('content/vocab/spellings.json', '', zodProblems(parsed.error))
    else for (const id of Object.keys(parsed.data)) if (!ids.has(id)) add('content/vocab/spellings.json', id, ['unknown vocabulary id'])
  }
}

// ---------- written questions of the lessons ----------
// (Their words and patterns, taught by their lesson: the audits below read them with everything else of the lesson.)
{
  const items = itemsOf(LEVELS.map((l) => loadLevel(l, new Map())).filter((d): d is LevelData => !!d))
  // Mistakes whose correction leaves a word out on purpose (`shorter: yes` in the draft).
  const shorter = new Set(existsSync(join(CONTENT, 'drills', 'shorter.json')) ? readJson<string[]>(join(CONTENT, 'drills', 'shorter.json')) : [])
  for (const level of LEVELS) {
    const lv = level.toLowerCase()
    const [source, built] = [join(CONTENT, 'drills', `${lv}.json`), join(DATA, 'drills', `${lv}.json`)]
    const drills = existsSync(built) ? readJson<Drill[]>(built) : []
    if (!existsSync(built) || JSON.stringify(drills) !== JSON.stringify(existsSync(source) ? readJson(source) : [])) problems.push(`drills/${lv}.json is stale (run npm run data:merge)`)
    const steps = new Set((existsSync(join(DATA, 'path', `${lv}.json`)) ? readJson<PathFile>(join(DATA, 'path', `${lv}.json`)).stages : []).flatMap((s) => s.steps).map(pathStepKey))
    for (const d of drills) {
      if (ids.has(d.id)) add(`drills/${lv}.json`, d.id, ['duplicate id'])
      ids.add(d.id)
      add(`drills/${lv}.json`, d.id, drillProblems(d, level, items))
      const lost = shorter.has(d.id) ? [] : lostWords(d)
      if (lost.length) add(`drills/${lv}.json`, d.id, [`the corrected sentence has lost 「${lost.join('、')}」`])
      if (!steps.has(d.step)) add(`drills/${lv}.json`, d.id, [`no step ${d.step} on the path`])
    }
  }
}

// ---------- more sentences and short talks for practice ----------
{
  const all = LEVELS.map((l) => loadLevel(l, new Map())).filter((d): d is LevelData => !!d)
  const items = itemsOf(all)
  const tokenizer = (await loadTokenizer()) as unknown as FullTokenizer
  for (const level of LEVELS) {
    const lv = level.toLowerCase()
    const name = `extra/${lv}.json`
    const [source, built] = [join(CONTENT, 'extra', `${lv}.json`), join(DATA, 'extra', `${lv}.json`)]
    if (!existsSync(built) || readFileSync(built, 'utf8').replaceAll('\r', '') !== extraText(existsSync(source) ? readJson<ExtraFile>(source) : { sentences: [], dialogues: [] })) problems.push(`${name} is stale (run npm run data:merge)`)
    if (!existsSync(built)) continue
    const { sentences, dialogues } = readJson<ExtraFile>(built)
    const seen = new Set<string>()
    for (const s of sentences) {
      if (seen.has(s.id)) add(name, s.id, ['duplicate id'])
      seen.add(s.id)
      add(name, s.id, sentenceProblems(s, items, tokenizer))
    }
    for (const d of dialogues) {
      if (seen.has(d.id)) add(name, d.id, ['duplicate id'])
      seen.add(d.id)
      add(name, d.id, dialogueProblems(d))
    }
  }
}

// The imported word lists must carry the verb group / adjective type too, and agree with the built data.
for (const level of LEVELS) {
  const lv = level.toLowerCase()
  const file = join(CONTENT, 'vocab', lv, 'base.json')
  if (!existsSync(file)) continue
  const name = `content/vocab/${lv}/base.json`
  const built = new Map((vocab.get(level) ?? []).map((v) => [v.id, v]))
  for (const w of readJson<(Classified & { id: string })[]>(file)) {
    add(name, `${w.id} ${w.word}`, wordClassProblems(w))
    const b = built.get(w.id)
    if (b && (b.verbGroup !== w.verbGroup || b.adjType !== w.adjType)) {
      add(name, `${w.id} ${w.word}`, ['verbGroup / adjType differ from src/data (run npm run data:merge)'])
    }
  }
}

// Every word, grammar point and checkpoint sentence shows its own example sentence.
add('examples', 'shared', sharedSentenceProblems([
  ...[...vocab.values()].flat().map((v) => ({ id: v.id, ja: v.example.ja })),
  ...[...grammar.values()].flatMap((g) => g.points.flatMap((p) => p.examples.map((e) => ({ id: p.id, ja: e.ja })))),
  ...[...checkpoints.values()].flatMap((c) => c.paraphrase.map((p) => ({ id: p.id, ja: p.ja }))),
]))

const manifestFile = join(DATA, 'manifest.json')
if (!existsSync(manifestFile)) problems.push('manifest.json is missing (run npm run data:merge)')
else {
  const r = ManifestSchema.safeParse(readJson(manifestFile))
  if (!r.success) add('manifest.json', '', zodProblems(r.error))
  else if (!sameCounts(r.data, computeManifest())) problems.push('manifest.json: counts are stale (run npm run data:merge)')
}

// Every Chinese text of every file: furigana only inside 「」, and those in pairs.
for (const file of allJson(DATA)) add(relative(DATA, file).replaceAll('\\', '/'), '', allQuoteProblems(readJson(file)))
add('i18n/zh-Hant.json', '', Object.entries(zhTexts).flatMap(([k, v]) => quoteProblems(k, v.replace(/\{\w+\}/g, ''))))

// The official exam dates: real days, one for each exam of a city, and only from the organisers' own pages.
{
  const r = ExamsSchema.safeParse(readJson(join(DATA, 'exams.json')))
  if (!r.success) add('exams.json', '', zodProblems(r.error))
}

const tokenizer = await loadTokenizer()

// ★ questions: a particle never starts a piece with the next word stuck to it, and a word keeps its ending.
for (const [level, file] of grammar)
  for (const p of file.points)
    p.order.forEach((o, i) => add(`grammar/${level.toLowerCase()}.json`, `${p.id} ${p.pattern}`, starProblems(tokenizer, o, [p.pattern, p.formation]).map((m) => `order[${i}]: ${m}`)))

// The romaji of words with a particle は / へ / を (konnichiwa), found by the tokenizer.
if (!existsSync(PARTICLES_FILE)) problems.push('particles.json is missing (run npm run data:particles)')
else if (JSON.stringify(readJson(PARTICLES_FILE)) !== JSON.stringify(computeParticles(tokenizer)))
  problems.push('particles.json is stale (run npm run data:particles)')

// Taught before use: no study-path step uses a verb form or grammar point before the step that teaches it,
// unless content/ahead.json explains it under the sentence (scripts/lib/taught.ts, npm run audit:taught).
{
  const taughtLevels = LEVELS.map((l) => loadLevel(l, loadTopics())).filter((d): d is LevelData => !!d)
  const findings = audit(taughtLevels, new FormDetector(tokenizer as unknown as FullTokenizer, vocabWords()))
  const ahead = existsSync(AHEAD_FILE) ? readJson<AheadContent>(AHEAD_FILE) : {}
  problems.push(...taughtProblems(findings, ahead))
  // Questions and exercises use only words and kanji that earlier steps have taught (scripts/lib/taughtWords.ts).
  const baseline = existsSync(WORD_BASELINE_FILE) ? readJson<WordBaseline>(WORD_BASELINE_FILE) : {}
  problems.push(...wordProblems(wordAudit(taughtLevels, tokenizer as unknown as FullTokenizer), baseline))
  // The same on the path of readers of Chinese (src/lib/readerPath.ts): its kanji steps come later, merged.
  {
    // The same use is at another step number there (the path is shorter): compare without it.
    const same = (p: string) => p.replace(/ step \d+ /, ' ')
    const seen = new Set(problems.map(same))
    const zh = LEVELS.map((l) => loadLevel(l, loadTopics(), 'chinese')).filter((d): d is LevelData => !!d)
    const more = [
      ...taughtProblems(audit(zh, new FormDetector(tokenizer as unknown as FullTokenizer, vocabWords())), ahead),
      ...wordProblems(wordAudit(zh, tokenizer as unknown as FullTokenizer), baseline),
    ]
    problems.push(...more.filter((p) => !seen.has(same(p))).map((p) => `(path of readers of Chinese) ${p}`))
    // The texts of the mock exams and the extra practice: as they are written, and nothing in them that their level does not teach.
    const guide = readJson<Guide>(join(DATA, 'guide.json'))
    for (const level of LEVELS) {
      const made = { mock: mockTexts(level, tokenizer), more: moreTexts(level, tokenizer) }
      const sets = textSets.get(level) ?? []
      for (const [kind, x] of Object.entries(made)) {
        const file = join(DATA, kind, `${level.toLowerCase()}.json`)
        if (JSON.stringify(x) !== (existsSync(file) ? JSON.stringify(readJson(file)) : undefined)) problems.push(`${kind}/${level.toLowerCase()}.json is stale (run npm run data:merge -- ${level.toLowerCase()})`)
      }
      made.mock?.sets.forEach((s, i) => problems.push(...mockShortages(s, guide.levels.find((l) => l.level === level)!).map((p) => `mock/${level.toLowerCase()}.json, exam ${i + 1}: ${p}`)))
      const placed = placeTexts(sets.flatMap(textsToPlace), level, [taughtLevels, zh], new FormDetector(tokenizer as unknown as FullTokenizer, vocabWords()), new GrammarDetector(taughtLevels, tokenizer as unknown as FullTokenizer))
      for (const [id, p] of placed) if (p.problem) problems.push(`${id}: ${p.problem}`)
    }
    // Topic pages after the grammar their titles name, and not too many in a row (scripts/lib/topicOrder.ts), for both.
    // The paths as they were (content/path/before.json) name steps and points of today: else a learner's place is lost.
    const former = FormerPathsSchema.parse(readJson(join('content', 'path', 'before.json')))
    if (JSON.stringify(former) !== JSON.stringify(readJson(join(DATA, 'formerPaths.json')))) problems.push('formerPaths.json is stale (run npm run data:merge)')
    for (const d of taughtLevels)
      for (const [version, was] of Object.entries(former[d.level] ?? {})) {
        const now = new Set(readJson<PathFile>(join(DATA, 'path', `${d.level.toLowerCase()}.json`)).stages.flatMap((s) => s.steps).map(pathStepKey))
        const points = new Set(d.grammar.points.map((g) => g.id))
        const gone = [...was.steps.split(' ').filter((k) => !k.startsWith('review:') && !now.has(k)), ...Object.values(was.items ?? {}).flat().filter((id) => !points.has(id))]
        if (gone.length > 0) problems.push(`path ${d.level}: its version ${version} in content/path/before.json has ${gone.join(', ')}, which is not on the path`)
      }
    const order = (levels: LevelData[]) => levels.flatMap((d) => (d.path ? topicOrderProblems(d.path, topicFiles.values(), grammar).map((p) => `path ${d.level}: ${p}`) : []))
    problems.push(...new Set([...order(taughtLevels), ...order(zh)]))
  }
  const aheadFile = join(DATA, 'ahead.json')
  if (!existsSync(aheadFile)) problems.push('ahead.json is missing (run npm run data:merge)')
  else {
    const r = AheadFileSchema.safeParse(readJson(aheadFile))
    if (!r.success) add('ahead.json', '', zodProblems(r.error))
    else if (JSON.stringify(r.data) !== JSON.stringify(buildAhead(ahead, grammarPoints(), readJson<TopicIndex>(join(DATA, 'topics.json')))))
      problems.push('ahead.json is stale (run npm run data:merge)')
  }
}

// The common grammar of every level is taught (content/grammar/checklist.json).
problems.push(...checklistProblems(readJson<Checklist>(join('content', 'grammar', 'checklist.json')), taughtPlaces(LEVELS.map((l) => readJson<GrammarFile>(join(DATA, 'grammar', `${l.toLowerCase()}.json`))), [...topicFiles.values()])))

// One right answer: every question and every wrong option was passed by two judges as it is now (scripts/judge).
problems.push(...judgedProblems())

// Readers of Chinese: no question that can be answered by matching characters (scripts/lib/free.ts).
const levelData = new Map(LEVELS.map((l) => [l, levelFiles(l)] as const))
for (const [level, checked] of readChecked()) {
  const marks = JSON.stringify(checked)
  storeMarks(checked, freeMarks(level, levelData, checked))
  if (JSON.stringify(checked) !== marks) problems.push(`checked/${level.toLowerCase()}.json: the marks of free questions are out of date (run npm run data:free)`)
}
problems.push(...freeQuestions(levelData).map((p) => `(readers of Chinese) ${p}`))
// … and no word, kanji or grammar point is left with too few kinds of question.
problems.push(...coverageProblems())
// 三十ページ is さんじゅっページ, in every text of every file.
for (const f of readdirSync(DATA, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.json'))) problems.push(...tenProblems(readJson(join(DATA, f))).map((p) => `${f.replaceAll('\\', '/')} ${p}`))

// ---------- report ----------
const rows =LEVELS.map((level) => {
  const v = vocab.get(level) ?? []
  const g = grammar.get(level)
  const c = checkpoints.get(level)
  return {
    level,
    words: v.length,
    'vocab lessons': v.reduce((m, x) => Math.max(m, x.lesson), 0),
    grammar: g?.points.length ?? 0,
    'grammar lessons': g?.lessons.length ?? 0,
    examples: v.length + (g?.points.reduce((n, p) => n + p.examples.length, 0) ?? 0),
    'fill-in': g?.points.reduce((n, p) => n + p.fill.length, 0) ?? 0,
    '★ order': g?.points.reduce((n, p) => n + p.order.length, 0) ?? 0,
    paraphrase: c?.paraphrase.length ?? 0,
    passages: c?.passages.length ?? 0,
    kanji: kanjiFiles.get(level)?.kanji.length ?? 0,
    topics: [...topicFiles.values()].filter((t) => t.levels.some((l) => l.level === level)).length,
    reading: (readingFiles.get(level)?.passages.length ?? 0) + (readingFiles.get(level)?.cloze.length ?? 0),
    listening: listeningFiles.get(level)?.items.length ?? 0,
  }
})
console.table(rows)

// A text without a recording is read by the voice of the device: worth knowing, not wrong (scripts/audio/README.md).
const spoken = allSpoken()
const silent = spoken.filter((s) => !existsSync(join(DATA, '../../audio', recordingFile(s.markup, s.speaker, (retakes as Record<string, number>)[recordingKey(s.markup, s.speaker)]))))
console.log(silent.length ? `! ${silent.length} of ${spoken.length} spoken texts have no recording yet (scripts/audio/README.md)` : `✓ all ${spoken.length} spoken texts have a recording`)

if (problems.length) {
  console.error(`\n✗ ${problems.length} problem(s):`)
  // What only waits for the judges comes last.
  const waits = (p: string) => Number(p.startsWith('judged: '))
  for (const p of [...problems].sort((a, b) => waits(a) - waits(b)).slice(0, 80)) console.error(`  - ${p}`)
  if (problems.length > 80) console.error(`  … and ${problems.length - 80} more`)
  process.exit(1)
}
if (vocab.size === 0 && grammar.size === 0) {
  console.error('✗ no data files found under src/data')
  process.exit(1)
}
console.log('✓ all data files are valid')
