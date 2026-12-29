/**
 * Build the app data for one level from the authored content.
 *
 *   npm run data:merge -- n5 [--allow-partial]
 *
 * content/vocab/<level>/{base.json,done/*.json}      → src/data/vocab/<level>.json, and the words of
 *                    content/vocab/old.json           → src/data/old/<level>.json
 * content/grammar/<level>/{outline,lessons,lesson-*} → src/data/grammar/<level>.json
 * content/checkpoint/<level>.json                    → src/data/checkpoint/<level>.json
 * content/kanji/<level>/{base,notes}.json            → src/data/kanji/<level>.json
 * content/reading/<level>/{passages,cloze}-*.json    → src/data/reading/<level>.json
 * content/listening/<level>/*.json                   → src/data/listening/<level>.json
 * content/texts/<level>-{mock,more}-*.txt            → src/data/{mock,more}/<level>.json (exam-only sets, extra practice)
 * content/path/<level>.json                          → src/data/path/<level>.json
 * content/path/before.json                           → src/data/formerPaths.json (src/lib/movedPath.ts)
 * and, for all levels: content/topics → src/data/topics/<topic>.json + topics.json,
 * content/guide/guide.json → src/data/guide.json, content/foundations/kana.json →
 * src/data/kana.json, content/ahead.json → src/data/ahead.json, and src/data/manifest.json.
 */
import { kanjiLayout, mainLessons, wordChars } from './lib/kanjiLayout.ts'
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { CONTENT, DATA, existsSync, listJson, lower, parseLevel, readJson, writeJson } from './lib/paths.ts'
import type { AuthoredVocab, KanjiNotes } from './lib/checks.ts'
import { computeManifest, readPinned } from './lib/manifest.ts'
import { drillsText } from './lib/drills.ts'
import { extraText } from './lib/extra.ts'
import { loadTokenizer } from './lib/particles.ts'
import { draftFiles, mockTexts, moreTexts } from './lib/texts.ts'
import { readOldWords } from './lib/oldWords.ts'
import { AHEAD_FILE, buildAhead, grammarPoints, type AheadContent } from './lib/taught.ts'
import { hasKanji } from '../src/lib/furigana.ts'
import { zhContext, zhOf } from './lib/zhWords.ts'
import { applyReaderRuns, type ReaderRuns } from './lib/readerMerge.ts'
import type { BaseKanji } from './import-kanji.ts'
import type { BaseWord } from './import-vocab.ts'
import {
  LEVELS,
  OLD_LESSON,
  TAGS,
  TOPICS,
  type CheckpointData,
  type WordFormation,
  type Cloze,
  type ConjReference,
  type Drill,
  type ExtraFile,
  type GrammarFile,
  type GrammarPoint,
  type Kanji,
  type KanjiFile,
  type Level,
  type ListeningFile,
  type ListeningItem,
  type Localized,
  type OldWord,
  type PathFile,
  type ReadingFile,
  type ReadingPassage,
  type TopicFile,
  type TopicIndex,
  type TopicLevel,
  type VocabItem,
  FormerPathsSchema,
} from '../src/data/schema.ts'

const level = parseLevel(process.argv[2])
const allowPartial = process.argv.includes('--allow-partial')
const lv = lower(level)
const LESSON_SIZE = 20
/** Words shown under each kanji: from the level first, then from the easier levels. */
const MAX_COMPOUNDS = 6
let incomplete = false

function writeLines(file: string, items: unknown[]): void {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, '[\n' + items.map((i) => JSON.stringify(i)).join(',\n') + '\n]\n', 'utf8')
}

// ---------- vocabulary ----------
const bare = (x: string) => x.replace(/〜/g, '')
/** Written forms of every level, for the cross-level `readings` and `spellings` of each word. */
function allWordForms(): { id: string; word: string; reading: string; alt: string[] }[] {
  return LEVELS.flatMap((L) => {
    const f = join(CONTENT, 'vocab', lower(L), 'base.json')
    return existsSync(f) ? readJson<BaseWord[]>(f).map((w) => ({ id: w.id, word: bare(w.word), reading: bare(w.reading), alt: (w.alt ?? []).map(bare) })) : []
  })
}
const vocabDir = join(CONTENT, 'vocab', lv)
if (existsSync(join(vocabDir, 'base.json'))) {
  const base = readJson<BaseWord[]>(join(vocabDir, 'base.json'))
  const authored = new Map<string, AuthoredVocab>()
  for (const f of listJson(join(vocabDir, 'done'))) {
    for (const a of readJson<AuthoredVocab[]>(f)) authored.set(a.id, a)
  }
  const missing = base.filter((w) => !authored.has(w.id))
  if (missing.length) {
    incomplete = true
    console.warn(`vocab: ${missing.length} of ${base.length} words have no authored entry yet`)
  }
  const tagRank = (a: AuthoredVocab) => TAGS.indexOf(a.tags[0])
  // content/vocab/pinned.json: words kept out of the frequency order and placed together in one extra,
  // named lesson after the numbered ones (the everyday greetings at N5). Appending keeps every other
  // lesson number stable; the app shows the lesson by its name and studies it first.
  const pinnedLessons = readPinned()[lv] ?? []
  const pinnedIds = new Set(pinnedLessons.flatMap((p) => p.ids))
  // content/vocab/old.json: words people no longer say. They leave the lessons for the level's list of old words
  // (src/data/old), so nothing practises or tests them. A lesson keeps its number and its other words: the old word
  // still counts where it was, and a word that replaces it (`by`) takes its place there.
  const old = readOldWords()
  const replaces = new Map(Object.entries(old).flatMap(([id, o]) => (o.by ? [[o.by, id] as const] : [])))
  const all = base
    .filter((w) => authored.has(w.id))
    .map((w) => ({ w, a: authored.get(w.id)! }))
  const byId = new Map(all.map((x) => [x.w.id, x]))
  const ready = all
    .filter((x) => !pinnedIds.has(x.w.id) && !replaces.has(x.w.id))
    .sort((x, y) => x.a.freq - y.a.freq || tagRank(x.a) - tagRank(y.a) || x.w.id.localeCompare(y.w.id))
  const lessonCount = Math.max(1, Math.round(ready.length / LESSON_SIZE))
  type Placed = (typeof all)[number] & { lesson: number }
  const placed: Placed[] = ready.map((x, i) => ({ ...x, lesson: Math.min(Math.floor(i / LESSON_SIZE) + 1, lessonCount) }))
  const taught: Placed[] = [
    ...placed.flatMap((x): Placed[] => {
      const by = old[x.w.id]?.by
      if (!old[x.w.id]) return [x]
      return by && byId.has(by) ? [{ ...byId.get(by)!, lesson: x.lesson }] : []
    }),
    ...pinnedLessons.flatMap((p, i) => p.ids.flatMap((id) => (byId.has(id) ? [{ ...byId.get(id)!, lesson: lessonCount + 1 + i }] : []))),
  ]
  // content/vocab/readings.json: other accepted readings per word id (hand-made).
  const readingsFile = join(CONTENT, 'vocab', 'readings.json')
  const manualReadings = existsSync(readingsFile) ? readJson<Record<string, string[]>>(readingsFile) : {}
  // content/vocab/spellings.json: other spellings of a word that are not vocabulary items themselves (hand-made).
  const spellingsFile = join(CONTENT, 'vocab', 'spellings.json')
  const manualSpellings = existsSync(spellingsFile) ? readJson<Record<string, string[]>>(spellingsFile) : {}
  // content/vocab/typed.json: what a typed reading of the word alone may be beside those (judged), and which readings of the
  // same characters are another word. content/vocab/after.json: words said in another way after a number or a word.
  const typed = readJson<Record<string, { also?: string[]; others?: string[] }>>(join(CONTENT, 'vocab', 'typed.json'))
  const after = readJson<Record<string, string[]>>(join(CONTENT, 'vocab', 'after.json'))
  const forms = allWordForms()
  // Same meaning as in Chinese, or a false friend: for readers of Chinese (scripts/lib/zhWords.ts).
  const zhCtx = zhContext(
    LEVELS.map((L) => join(CONTENT, 'kanji', lower(L), 'notes.json'))
      .filter(existsSync)
      .map((f) => readJson<KanjiNotes>(f)),
    Object.keys(readJson<Record<string, string>>(join(CONTENT, 'vocab', 'false-friends.json'))),
  )
  const build = ({ w, a, lesson }: Placed): VocabItem => {
    const item: VocabItem = {
      id: w.id,
      level,
      lesson,
      word: w.word,
      reading: w.reading,
      pos: w.pos,
      ...(w.verbGroup !== undefined ? { verbGroup: w.verbGroup } : {}),
      ...(w.adjType !== undefined ? { adjType: w.adjType } : {}),
      meanings: { en: a.en ?? w.en, zhHant: a.zh },
      example: { ja: a.ex.ja, furigana: a.ex.furigana, en: a.ex.en, zhHant: a.ex.zh, target: a.ex.target },
      tags: a.tags,
    }
    if (w.alt?.length) item.alt = w.alt
    const zh = zhOf(w.id, w.word, w.reading, a.zh, zhCtx)
    if (zh) item.zh = zh
    // Other readings of the same word (hand-made, same meaning): accepted when typing.
    const word = bare(w.word)
    const reading = bare(w.reading)
    const readings = [...new Set((manualReadings[w.id] ?? []).map(bare))].filter((r) => r && r !== reading)
    if (readings.length) item.readings = readings
    // Readings of other items (any level) written the same way: a different word (人気 にんき / ひとけ),
    // so not accepted when typing, but never offered as a wrong reading either.
    const homographs = [
      ...new Set(forms.filter((o) => o.id !== w.id && o.word === word).map((o) => o.reading)),
    ].filter((r) => r && r !== reading && !readings.includes(r))
    if (homographs.length) item.homographs = homographs
    if (typed[w.id]?.also?.length) item.also = typed[w.id].also
    if (typed[w.id]?.others?.length) item.others = typed[w.id].others
    if (after[w.id]) item.after = after[w.id]
    // Other spellings (any level) that sound the same: not valid wrong options for a kanji-writing question.
    const spellings = [
      ...new Set(
        [...(manualSpellings[w.id] ?? [])].concat(forms
          .filter((o) => o.id !== w.id && o.reading === reading && o.word !== word)
          .flatMap((o) => [o.word, ...o.alt]))
          .filter((x) => hasKanji(x) && x !== word && !(w.alt ?? []).includes(x)),
      ),
    ]
    if (spellings.length) item.spellings = spellings
    return item
  }
  const items = taught.map(build)
  writeLines(join(DATA, 'vocab', `${lv}.json`), items)
  const oldItems = placed
    .filter((x) => old[x.w.id])
    .map((x): OldWord => ({ ...build({ ...x, lesson: OLD_LESSON }), lesson: OLD_LESSON, now: old[x.w.id].now, note: old[x.w.id].note }))
  writeLines(join(DATA, 'old', `${lv}.json`), oldItems)
  console.log(`vocab: ${items.length} words in ${lessonCount + pinnedLessons.length} lessons, ${oldItems.length} old words`)
}

// ---------- grammar ----------
const grammarDir = join(CONTENT, 'grammar', lv)
if (existsSync(join(grammarDir, 'outline.json'))) {
  const outline = readJson<{ id: string; lesson: number; pattern: string }[]>(join(grammarDir, 'outline.json'))
  const lessons = readJson<{ lesson: number; title: Localized }[]>(join(grammarDir, 'lessons.json'))
  const written = new Map<string, GrammarPoint>()
  for (const f of listJson(grammarDir).filter((p) => /lesson-\d+\.json$/.test(p))) {
    for (const p of readJson<GrammarPoint[]>(f)) written.set(p.id, p)
  }
  const missing = outline.filter((o) => !written.has(o.id))
  if (missing.length) {
    incomplete = true
    console.warn(`grammar: ${missing.length} of ${outline.length} points are not written yet`)
  }
  const points = outline.filter((o) => written.has(o.id)).map((o) => written.get(o.id)!)
  if (points.length) {
    const present = new Set(points.map((p) => p.lesson))
    const ids = new Set(points.map((p) => p.id))
    const file: GrammarFile = {
      level,
      lessons: lessons.filter((l) => present.has(l.lesson)),
      // While a level is partly written, drop links to points that do not exist yet.
      points: points.map((p) => ({ ...p, similar: p.similar.filter((s) => ids.has(s) || !s.startsWith(lv)) })),
    }
    mkdirSync(join(DATA, 'grammar'), { recursive: true })
    writeFileSync(
      join(DATA, 'grammar', `${lv}.json`),
      `{"level":${JSON.stringify(level)},\n"lessons":${JSON.stringify(file.lessons)},\n"points":[\n` +
        file.points.map((p) => JSON.stringify(p)).join(',\n') +
        '\n]}\n',
      'utf8',
    )
    console.log(`grammar: ${points.length} points in ${present.size} lessons`)
  }
}

// ---------- checkpoint ----------
const cpFile = join(CONTENT, 'checkpoint', `${lv}.json`)
if (existsSync(cpFile)) {
  const cp = readJson<CheckpointData>(cpFile)
  // 語形成 items are written in their own file and travel with the checkpoint data.
  const wfFile = join(CONTENT, 'word-formation', `${lv}.json`)
  if (existsSync(wfFile)) cp.wordFormation = readJson<WordFormation[]>(wfFile)
  writeJson(join(DATA, 'checkpoint', `${lv}.json`), cp, false)
  console.log(
    `checkpoint: ${cp.paraphrase.length} paraphrase items, ${cp.passages.length} passages, ${cp.usage?.length ?? 0} usage items` +
      (cp.wordFormation ? `, ${cp.wordFormation.length} word-formation items` : ''),
  )
} else {
  incomplete = true
  console.warn('checkpoint: content/checkpoint file not written yet')
}

// ---------- kanji ----------
const kanjiDir = join(CONTENT, 'kanji', lv)
if (existsSync(join(kanjiDir, 'base.json'))) {
  const base = new Map(readJson<BaseKanji[]>(join(kanjiDir, 'base.json')).map((b) => [b.char, b]))
  const notesFile = join(kanjiDir, 'notes.json')
  if (!existsSync(notesFile)) {
    incomplete = true
    console.warn('kanji: notes.json not written yet')
  } else {
    const notes = readJson<KanjiNotes>(notesFile)
    const vf = join(DATA, 'vocab', `${lv}.json`)
    const words = existsSync(vf) ? readJson<VocabItem[]>(vf) : []
    // A kanji of this level often appears only in easier words (私 in the N5 word 私): take those too.
    const easier = LEVELS.slice(0, LEVELS.indexOf(level))
      .reverse()
      .flatMap((l) => {
        const f = join(DATA, 'vocab', `${lower(l)}.json`)
        return existsSync(f) ? readJson<VocabItem[]>(f) : []
      })
    // content/kanji/alone.json: readings of the kanji as a word of its own that are not among those shown (judged).
    const alone = readJson<Record<string, string[]>>(join(CONTENT, 'kanji', 'alone.json'))
    const kanji: Kanji[] = kanjiLayout(notes.kanji, wordChars()).map(({ kanji: n, lesson, extra }) => {
      const b = base.get(n.char)
      if (!b) throw new Error(`kanji ${n.char} is in notes.json but not in base.json`)
      const k: Kanji = {
        id: b.id,
        level,
        lesson,
        char: n.char,
        on: n.on,
        kun: n.kun,
        meanings: { en: n.en, zhHant: n.zh },
        strokes: b.strokes,
        radical: b.radical,
        tags: n.tags,
        compounds: [...words, ...easier].filter((w) => w.word.includes(n.char)).slice(0, MAX_COMPOUNDS).map((w) => w.id),
      }
      if (extra) k.extra = true
      if (n.tw) k.tw = n.tw
      if (n.note) k.note = n.note
      if (alone[n.char]) k.alone = alone[n.char]
      return k
    })
    const missing = [...base.keys()].filter((c) => !notes.kanji.some((n) => n.char === c))
    if (missing.length) {
      incomplete = true
      console.warn(`kanji: ${missing.length} of ${base.size} kanji have no notes yet`)
    }
    const file: KanjiFile = { level, kanji, falseFriends: notes.falseFriends }
    mkdirSync(join(DATA, 'kanji'), { recursive: true })
    writeFileSync(
      join(DATA, 'kanji', `${lv}.json`),
      `{"level":${JSON.stringify(level)},\n"kanji":[\n` +
        kanji.map((k) => JSON.stringify(k)).join(',\n') +
        `\n],\n"falseFriends":${JSON.stringify(file.falseFriends)}}\n`,
      'utf8',
    )
    console.log(`kanji: ${kanji.length} kanji in ${mainLessons(kanji)} lessons (${kanji.filter((k) => k.extra).length} more that no word uses), ${file.falseFriends.length} false friends`)
  }
} else {
  incomplete = true
  console.warn(`kanji: content/kanji/${lv}/base.json missing (run npm run data:kanji -- ${lv})`)
}

/** All entries of the JSON-array files in a folder, sorted by id. */
function collect<T extends { id: string }>(dir: string, match: RegExp): T[] {
  return listJson(dir)
    .filter((f) => match.test(f))
    .flatMap((f) => readJson<T[]>(f))
    .sort((a, b) => a.id.localeCompare(b.id))
}

// ---------- reading ----------
const readingDir = join(CONTENT, 'reading', lv)
const passages = collect<ReadingPassage>(readingDir, /passages-\d+\.json$/)
const cloze = collect<Cloze>(readingDir, /cloze-\d+\.json$/)
if (passages.length) {
  const file: ReadingFile = { level, passages, cloze }
  writeJson(join(DATA, 'reading', `${lv}.json`), file, false)
  console.log(`reading: ${passages.length} passages, ${cloze.length} text-grammar passages`)
} else {
  incomplete = true
  console.warn('reading: no passages written yet')
}

// ---------- listening ----------
const listening = collect<ListeningItem>(join(CONTENT, 'listening', lv), /\.json$/)
if (listening.length) {
  const file: ListeningFile = { level, items: listening }
  writeJson(join(DATA, 'listening', `${lv}.json`), file, false)
  console.log(`listening: ${listening.length} items`)
} else {
  incomplete = true
  console.warn('listening: no items written yet')
}

// ---------- texts for mock exams only, and extra practice ----------
if (draftFiles(level, 'mock').length + draftFiles(level, 'more').length) {
  const tokenizer = await loadTokenizer()
  const mock = mockTexts(level, tokenizer)
  const more = moreTexts(level, tokenizer)
  if (mock) writeJson(join(DATA, 'mock', `${lv}.json`), mock, false)
  if (more) writeJson(join(DATA, 'more', `${lv}.json`), more, false)
  console.log(`mock exams: ${mock?.sets.length ?? 0} sets; more practice: ${(more?.passages.length ?? 0) + (more?.cloze.length ?? 0)} texts, ${more?.items.length ?? 0} recordings`)
}

// ---------- written questions of the lessons ----------
const drillFile = join(CONTENT, 'drills', `${lv}.json`)
const drills = existsSync(drillFile) ? readJson<Drill[]>(drillFile) : []
mkdirSync(join(DATA, 'drills'), { recursive: true })
writeFileSync(join(DATA, 'drills', `${lv}.json`), drillsText(drills), 'utf8')
console.log(`written questions: ${drills.length}`)

// ---------- more sentences and short talks for practice ----------
const extraFile = join(CONTENT, 'extra', `${lv}.json`)
const extra = existsSync(extraFile) ? readJson<ExtraFile>(extraFile) : { sentences: [], dialogues: [] }
mkdirSync(join(DATA, 'extra'), { recursive: true })
writeFileSync(join(DATA, 'extra', `${lv}.json`), extraText(extra), 'utf8')
console.log(`more sentences: ${extra.sentences.length}, talks: ${extra.dialogues.length}`)

// ---------- study path ----------
const pathFile = join(CONTENT, 'path', `${lv}.json`)
if (existsSync(pathFile)) {
  // Kanji steps that readers of Chinese take together (content/path/reader.json, scripts/lib/readerMerge.ts).
  const runsFile = join(CONTENT, 'path', 'reader.json')
  const runs = existsSync(runsFile) ? readJson<ReaderRuns>(runsFile)[level] : undefined
  const path = applyReaderRuns(readJson<PathFile>(pathFile), runs)
  writeJson(join(DATA, 'path', `${lv}.json`), path, false)
  console.log(`path: ${path.stages.length} stages, ${path.stages.reduce((n, s) => n + s.steps.length, 0)} steps`)
} else {
  incomplete = true
  console.warn('path: content/path file not written yet')
}

// The paths as former versions of the saved progress knew them.
writeJson(join(DATA, 'formerPaths.json'), FormerPathsSchema.parse(readJson(join(CONTENT, 'path', 'before.json'))), false)

// ---------- topics (all levels) ----------
const topicIndex = readJson<TopicIndex>(join(CONTENT, 'topics', 'index.json'))
writeJson(join(DATA, 'topics.json'), topicIndex)
for (const id of TOPICS) {
  const levels = LEVELS.flatMap((l) => {
    const f = join(CONTENT, 'topics', id, `${lower(l as Level)}.json`)
    return existsSync(f) ? [{ level: l as Level, sections: readJson<TopicLevel>(f).sections }] : []
  })
  const out = join(DATA, 'topics', `${id}.json`)
  if (levels.length) writeJson(out, { id, levels } satisfies TopicFile, false)
  const entry = topicIndex.find((t) => t.id === id)
  if (entry?.levels.includes(level) && !levels.some((l) => l.level === level)) {
    incomplete = true
    console.warn(`topics: ${id} has no ${level} page yet`)
  }
}
console.log(`topics: ${TOPICS.filter((t) => existsSync(join(CONTENT, 'topics', t, `${lv}.json`))).length} pages at ${level}`)

// ---------- notes on grammar a sentence uses before the path teaches it (all levels) ----------
if (existsSync(AHEAD_FILE)) {
  const ahead = buildAhead(readJson<AheadContent>(AHEAD_FILE), grammarPoints(), topicIndex)
  writeJson(join(DATA, 'ahead.json'), ahead, false)
  console.log(`ahead: ${Object.values(ahead).reduce((n, m) => n + Object.keys(m).length, 0)} sentences with notes`)
}

// ---------- guide and kana (shared by all levels) ----------
for (const [from, to] of [
  [join(CONTENT, 'guide', 'guide.json'), join(DATA, 'guide.json')],
  [join(CONTENT, 'foundations', 'kana.json'), join(DATA, 'kana.json')],
]) {
  if (existsSync(from)) writeJson(to, readJson(from), false)
  else {
    incomplete = true
    console.warn(`${from} not written yet`)
  }
}

// ---------- conjugation reference (shared by all levels) ----------
const conjFile = join(CONTENT, 'conjugation', 'reference.json')
if (existsSync(conjFile)) {
  const ref = readJson<ConjReference>(conjFile)
  writeJson(join(DATA, 'conjugation.json'), ref)
  console.log(`conjugation: ${ref.forms.length} verb forms, ${ref.adjectives.forms.length} adjective forms`)
}

// ---------- manifest ----------
writeJson(join(DATA, 'manifest.json'), computeManifest())

if (incomplete && !allowPartial) {
  console.error('\nLevel is incomplete. Finish the content, or pass --allow-partial to build what exists.')
  process.exit(1)
}
console.log('done')
