/**
 * Content checks shared by `data:check` (one authored batch) and `validate`
 * (everything under src/data). Each function returns a list of problems.
 */
import { exampleReadingProblem } from './exampleReading.ts'
import { KANJI_TAGS, type KanjiTag } from '../../src/lib/readerPath.ts'
import * as OpenCC from 'opencc-js'
import { toKana } from 'wanakana'
import { z } from 'zod'
import {
  BLANK,
  FalseFriendSchema,
  ITEM_TYPES,
  KANA_GROUPS,
  LISTENING_FORMATS_BY_LEVEL,
  LocalizedSchema,
  READING_FORMATS_BY_LEVEL,
  TAGS,
  type CheckpointData,
  type Cloze,
  type ConjReference,
  type GrammarPoint,
  type Guide,
  type ItemType,
  type KanaNotes,
  type KanjiFile,
  type Level,
  type ListeningItem,
  type Localized,
  type OldWord,
  type PathFile,
  type Pos,
  type ReadingFormat,
  type ReadingPassage,
  type TopicIndex,
  type TopicLevel,
  type VocabItem,
  type WordFormation,
} from '../../src/data/schema.ts'
import { coverageProblems, pathCoverage, type PathNeeds } from './pathCoverage.ts'
import { moras } from '../../src/lib/pitch.ts'
import { clozeMark } from '../../src/lib/reading.ts'
import { ITEM_SKILL } from '../../src/lib/mock.ts'
import type { BaseKanji } from '../import-kanji.ts'
import type { OldWordEntry } from './oldWords.ts'
import { isFreeByKanji } from './free.ts'
import { topicSections } from '../../src/lib/topicReader.ts'
import { ADJ_FORMS, GODAN_ENDINGS, VERB_FORMS, conjugate, formsFor, looksIchidan, type ConjGroup } from '../../src/lib/conjugate.ts'
import { furiganaProblems, hasKanji, stripFurigana } from '../../src/lib/furigana.ts'
import { looseTens } from '../../src/lib/ten.ts'
import { kanjiAboveLevel } from './kanjiLevels.ts'
import { wordClassProblems } from '../../src/lib/wordClass.ts'
import { NOT_TRADITIONAL, hasBareKana, isChineseQuote, nonTraditionalChars, wordingProblems } from './hanzi.ts'

const text = z.string().min(1).refine((s) => s.trim() === s, { message: 'leading/trailing space' })

/** One authored vocabulary entry in content/vocab/<level>/done/batch-XX.json */
export const AuthoredVocabSchema = z.strictObject({
  id: z.string().regex(/^n[1-5]-v-\d{4}$/),
  zh: z.array(text).min(1).max(4),
  ex: z.strictObject({ ja: text, furigana: text, target: text, en: text, zh: text }),
  tags: z.array(z.enum(TAGS)).min(1).max(3),
  freq: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  /** Optional replacement for the imported English glosses. */
  en: z.array(text).min(1).max(4).optional(),
  note: z.string().optional(),
})
export type AuthoredVocab = z.infer<typeof AuthoredVocabSchema>

export function zodProblems(err: z.ZodError): string[] {
  return err.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
}

export function zhProblems(label: string, value: string, allowQuotedJapanese: boolean): string[] {
  const out: string[] = []
  const bad = nonTraditionalChars(value)
  if (bad.length) out.push(`${label}: not Traditional Chinese characters: ${bad.join(' ')}`)
  if (allowQuotedJapanese ? hasBareKana(value) : /[぀-ヿ]/.test(value)) {
    out.push(`${label}: Japanese kana in Chinese text${allowQuotedJapanese ? ' outside 「」' : ''}`)
  }
  // 「…」 is Japanese (the site tags it lang="ja"); Chinese quoted inside Chinese is written 『…』.
  for (const m of value.matchAll(/「([^」]*)」/g)) {
    if (isChineseQuote(m[1])) out.push(`${label}: Chinese text in Japanese quotes 「${m[1]}」, write 『${m[1]}』`)
  }
  // Mainland wording, and one written form for 台/臺, 秘/祕, 污/汙 (see hanzi.ts).
  for (const p of wordingProblems(value)) out.push(`${label}: ${p}`)
  return out
}

/**
 * Furigana in a Chinese text is drawn only inside 「」 (withJapanese in src/components/Loc.tsx). Outside it, or when a 「 or 」
 * has no partner, the page cannot show it: it leaves the readings out there.
 */
export function quoteProblems(label: string, zh: string): string[] {
  const outside = zh.replace(/「[^「」]*」/g, '')
  const out: string[] = []
  if (/[{}|]/.test(outside)) out.push(`${label}: furigana outside 「」 in Chinese text: ${zh}`)
  if (/[「」]/.test(outside)) out.push(`${label}: 「 and 」 are not in pairs: ${zh}`)
  return out
}

/** The same for every Chinese text anywhere in a data file: whatever stands under a key `zh…`. */
export function allQuoteProblems(value: unknown, path = '', zh = false): string[] {
  if (typeof value === 'string') return zh ? quoteProblems(path, value) : []
  if (Array.isArray(value)) return value.flatMap((v, i) => allQuoteProblems(v, `${path}[${(v as { id?: string } | null)?.id ?? i}]`, zh))
  if (typeof value !== 'object' || value === null) return []
  return Object.entries(value).flatMap(([k, v]) => allQuoteProblems(v, path ? `${path}.${k}` : k, zh || /^zh/i.test(k)))
}

export function localizedProblems(label: string, loc: Localized): string[] {
  const out: string[] = []
  if (!loc.en.trim()) out.push(`${label}.en is empty`)
  if (!loc.zhHant.trim()) out.push(`${label}.zhHant is empty`)
  out.push(...zhProblems(`${label}.zhHant`, loc.zhHant, true))
  return out
}

function markupProblems(label: string, markup: string): string[] {
  return furiganaProblems(stripFurigana(markup), markup).map((p) => `${label}: ${p}`)
}

const INFLECTING: Pos[] = ['v1', 'v5', 'vk', 'adj-i']

/** Strings of which at least one must appear inside the example's target. */
export function wordStems(w: { word: string; reading: string; alt?: string[]; pos: Pos[] }): string[] {
  const forms = [w.word, w.reading, ...(w.alt ?? [])].map((f) => f.replace(/〜/g, ''))
  const out = new Set<string>()
  const inflects = w.pos.some((p) => INFLECTING.includes(p)) || forms.some((f) => f.endsWith('する'))
  for (const f of forms) {
    if (!f) continue
    out.add(f)
    if (inflects) {
      if (f.endsWith('する') && f.length > 2) out.add(f.slice(0, -2))
      else if (f.length > 1) out.add(f.slice(0, -1))
    }
  }
  if (w.reading === 'くる') for (const s of ['来', 'き', 'こ']) out.add(s)
  if (w.reading === 'する') for (const s of ['し', 'さ', 'せ', 'でき']) out.add(s)
  if (w.reading === 'いい' || w.reading === 'よい') for (const s of ['よ', '良']) out.add(s)
  if (w.reading === 'いく') for (const s of ['行', 'い']) out.add(s)
  return [...out]
}

export function exampleTargetProblems(
  w: { word: string; reading: string; alt?: string[]; pos: Pos[] },
  ja: string,
  target: string,
): string[] {
  const out: string[] = []
  if (!ja.includes(target)) out.push(`example.target "${target}" is not in the sentence`)
  if (!wordStems(w).some((s) => target.includes(s))) {
    out.push(`example.target "${target}" does not contain the word ${w.word} (${w.reading})`)
  }
  return out
}

/**
 * Example sentences shared by different items (a word's example, a grammar point's examples, a checkpoint
 * sentence): each item should show its own sentence, or the learner meets the same one under several words.
 */
export function sharedSentenceProblems(sentences: readonly { id: string; ja: string }[]): string[] {
  const byText = new Map<string, Set<string>>()
  for (const s of sentences) {
    const key = s.ja.replace(/\s/g, '')
    if (!byText.has(key)) byText.set(key, new Set())
    byText.get(key)!.add(s.id)
  }
  return [...byText].filter(([, ids]) => ids.size > 1).map(([ja, ids]) => `the same example sentence is used by ${[...ids].join(', ')}: ${ja}`)
}

export function authoredVocabProblems(
  base: { word: string; reading: string; alt?: string[]; pos: Pos[] },
  a: AuthoredVocab,
): string[] {
  const out: string[] = []
  a.zh.forEach((m, i) => out.push(...zhProblems(`zh[${i}]`, m, false)))
  if (new Set(a.zh).size !== a.zh.length) out.push('zh: duplicate meanings')
  out.push(...zhProblems('ex.zh', a.ex.zh, false))
  out.push(...furiganaProblems(a.ex.ja, a.ex.furigana).map((p) => `ex: ${p}`))
  out.push(...exampleTargetProblems(base, a.ex.ja, a.ex.target).map((p) => p.replace('example.', 'ex.')))
  if (/[぀-ヿ一-鿿]/.test(a.ex.en)) out.push('ex.en contains Japanese/Chinese characters')
  if (!/[。！？?!」]$/.test(a.ex.ja)) out.push('ex.ja should end with 。！or ？')
  return out
}

export function vocabItemProblems(v: VocabItem): string[] {
  const said = exampleReadingProblem(v)
  return [...itemProblems(v), ...(said ? [said] : [])]
}

function itemProblems(v: VocabItem): string[] {
  const out: string[] = []
  v.meanings.zhHant.forEach((m, i) => out.push(...zhProblems(`meanings.zhHant[${i}]`, m, false)))
  out.push(...zhProblems('example.zhHant', v.example.zhHant, false))
  out.push(...furiganaProblems(v.example.ja, v.example.furigana).map((p) => `example: ${p}`))
  out.push(...exampleTargetProblems(v, v.example.ja, v.example.target))
  if (!v.id.startsWith(v.level.toLowerCase())) out.push('id does not match level')
  for (const r of v.readings ?? []) {
    if (!/^[ぁ-ゟー]+$/.test(r)) out.push(`readings: "${r}" is not hiragana`)
    if (r === v.reading.replace(/〜/g, '')) out.push(`readings: "${r}" is the main reading`)
  }
  if (new Set(v.readings ?? []).size !== (v.readings ?? []).length) out.push('readings: duplicates')
  for (const x of v.spellings ?? []) if (!hasKanji(x)) out.push(`spellings: "${x}" has no kanji`)
  out.push(...wordClassProblems(v))
  return out
}

/**
 * A level's old words (src/data/old) are the ones listed in content/vocab/old.json: each has a note in both languages,
 * what people say now with furigana, and, when another word took its place in the lesson, that word.
 */
export function oldWordProblems(items: readonly OldWord[], listed: Readonly<Record<string, OldWordEntry>>, level: Level, taught: ReadonlyMap<string, unknown>): string[] {
  const out: string[] = []
  const lv = `${level.toLowerCase()}-`
  const built = new Set(items.map((v) => v.id))
  for (const id of Object.keys(listed)) if (id.startsWith(lv) && !built.has(id)) out.push(`${id} is in content/vocab/old.json but not on the list (run npm run data:merge)`)
  for (const v of items) {
    const label = `${v.id} ${v.word}`
    const src = listed[v.id]
    if (!src) out.push(`${label}: not in content/vocab/old.json (run npm run data:merge)`)
    else if (JSON.stringify([src.now, src.note]) !== JSON.stringify([v.now, v.note])) out.push(`${label}: stale (run npm run data:merge)`)
    if (taught.has(v.id)) out.push(`${label}: also in a lesson`)
    if (src?.by && !taught.has(src.by)) out.push(`${label}: ${src.by} should take its place, but is in no lesson`)
    out.push(...[...vocabItemProblems(v), ...localizedProblems('note', v.note), ...v.now.flatMap((w) => jaProblems('now', w))].map((p) => `${label}: ${p}`))
    if (v.now.some((w) => stripFurigana(w) === v.word)) out.push(`${label}: says itself as the word used now`)
  }
  return out
}

export function grammarPointProblems(p: GrammarPoint, knownIds: ReadonlySet<string>): string[] {
  const out: string[] = []
  if (!p.id.startsWith(p.level.toLowerCase())) out.push('id does not match level')
  out.push(...localizedProblems('meaning', p.meaning))
  out.push(...localizedProblems('explanation', p.explanation))
  out.push(...localizedProblems('notes', p.notes))

  const regs: RegExp[] = []
  for (const k of p.keys) {
    try {
      regs.push(new RegExp(k))
    } catch {
      out.push(`keys: invalid regular expression "${k}"`)
    }
  }
  p.examples.forEach((ex, i) => {
    out.push(...furiganaProblems(ex.ja, ex.furigana).map((m) => `examples[${i}]: ${m}`))
    out.push(...zhProblems(`examples[${i}].zhHant`, ex.zhHant, true))
    if (regs.length && !regs.some((r) => r.test(ex.ja))) {
      out.push(`examples[${i}]: sentence does not contain the pattern (keys: ${p.keys.join(' , ')}): ${ex.ja}`)
    }
  })
  if (new Set(p.examples.map((e) => e.ja)).size !== p.examples.length) out.push('examples: duplicate sentences')

  for (const s of p.similar) {
    if (s === p.id) out.push('similar: refers to itself')
    else if (!knownIds.has(s)) out.push(`similar: unknown id ${s}`)
  }

  p.fill.forEach((f, i) => {
    const label = `fill[${i}]`
    if (f.ja.split(BLANK).length !== 2) out.push(`${label}: sentence must contain exactly one ${BLANK}`)
    out.push(...furiganaProblems(f.ja, f.furigana).map((m) => `${label}: ${m}`))
    f.options.forEach((o, j) => out.push(...markupProblems(`${label}.options[${j}]`, o)))
    if (new Set(f.options.map(stripFurigana)).size !== 4) out.push(`${label}: options are not all different`)
    out.push(...zhProblems(`${label}.zhHant`, f.zhHant, true))
  })

  p.order.forEach((o, i) => {
    const label = `order[${i}]`
    if (!o.prefix && !o.suffix) out.push(`${label}: needs a prefix or a suffix`)
    if (o.prefix) out.push(...markupProblems(`${label}.prefix`, o.prefix))
    if (o.suffix) out.push(...markupProblems(`${label}.suffix`, o.suffix))
    o.pieces.forEach((piece, j) => out.push(...markupProblems(`${label}.pieces[${j}]`, piece)))
    if (new Set(o.pieces.map(stripFurigana)).size !== 4) out.push(`${label}: pieces are not all different`)
    if (o.pieces.some((piece) => /[。、？！]/.test(stripFurigana(piece)))) {
      out.push(`${label}: pieces must not contain punctuation (put it in prefix/suffix)`)
    }
    out.push(...zhProblems(`${label}.zhHant`, o.zhHant, true))
  })
  return out
}

/** Stems that every sentence of a 用法 item must contain: the word without its inflecting ending. */
export function usageStems(word: string, reading: string, alt: readonly string[] = []): string[] {
  const stem = (w: string) => {
    const bare = w.replace(/[〜～]/g, '')
    if (bare.length > 2 && bare.endsWith('する')) return bare.slice(0, -2)
    if (bare.length > 1 && /[うくぐすつぬぶむるい]$/.test(bare)) return bare.slice(0, -1)
    return bare
  }
  return [...new Set([word, reading, ...alt].map(stem).filter(Boolean))]
}

/** Plain text and kana reading of a furigana-markup sentence. */
function readingOf(markup: string): string {
  return markup.replace(/\{([^{}|]+)\|([^{}|]+)\}/g, '$2')
}

export interface UsageWord { word: string; reading: string; alt?: string[] }

export function checkpointProblems(data: CheckpointData, knownIds: ReadonlySet<string>, words?: ReadonlyMap<string, UsageWord>): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const checkRefs = (label: string, refs: string[]) => {
    for (const r of refs) if (!knownIds.has(r)) out.push(`${label}: unknown ref ${r}`)
  }
  // Explanations quote Japanese: every kanji above the item's level needs furigana.
  const explainProblems = (label: string, loc: Localized) => proseProblems(label, loc, false, data.level)
  for (const p of data.paraphrase) {
    if (seen.has(p.id)) out.push(`${p.id}: duplicate id`)
    seen.add(p.id)
    out.push(...furiganaProblems(p.ja, p.furigana).map((m) => `${p.id}: ${m}`))
    p.options.forEach((o, j) => out.push(...markupProblems(`${p.id}.options[${j}]`, o)))
    if (new Set(p.options.map(stripFurigana)).size !== 4) out.push(`${p.id}: options are not all different`)
    out.push(...explainProblems(`${p.id}.explain`, p.explain))
    checkRefs(p.id, p.refs)
  }
  for (const r of data.passages) {
    if (seen.has(r.id)) out.push(`${r.id}: duplicate id`)
    seen.add(r.id)
    out.push(...localizedProblems(`${r.id}.title`, r.title))
    out.push(...localizedProblems(`${r.id}.translation`, r.translation))
    r.paragraphs.forEach((para, j) => out.push(...markupProblems(`${r.id}.paragraphs[${j}]`, para)))
    r.questions.forEach((q, j) => {
      out.push(...markupProblems(`${r.id}.questions[${j}].q`, q.q))
      q.options.forEach((o, k) => out.push(...markupProblems(`${r.id}.questions[${j}].options[${k}]`, o)))
      if (new Set(q.options.map(stripFurigana)).size !== 4) out.push(`${r.id}.questions[${j}]: options are not all different`)
      out.push(...explainProblems(`${r.id}.questions[${j}].explain`, q.explain))
    })
    checkRefs(r.id, r.refs)
  }
  const usageWords = new Set<string>()
  for (const u of data.usage ?? []) {
    if (seen.has(u.id)) out.push(`${u.id}: duplicate id`)
    seen.add(u.id)
    if (!knownIds.has(u.word)) out.push(`${u.id}: unknown word ${u.word}`)
    if (usageWords.has(u.word)) out.push(`${u.id}: ${u.word} is tested twice`)
    usageWords.add(u.word)
    u.options.forEach((o, j) => {
      out.push(...markupProblems(`${u.id}.options[${j}]`, o))
      if (!/[。？！]$/.test(stripFurigana(o))) out.push(`${u.id}.options[${j}]: end the sentence with 。, ？ or ！`)
    })
    if (new Set(u.options.map(stripFurigana)).size !== 4) out.push(`${u.id}: options are not all different`)
    const w = words?.get(u.word)
    if (w) {
      const stems = usageStems(w.word, w.reading, w.alt)
      u.options.forEach((o, j) => {
        const plain = stripFurigana(o)
        const kana = readingOf(o)
        if (!stems.some((s) => plain.includes(s) || kana.includes(s))) {
          out.push(`${u.id}.options[${j}]: does not contain ${w.word} (looked for ${stems.join(' / ')})`)
        }
      })
    }
    out.push(...localizedProblems(`${u.id}.translation`, u.translation))
    out.push(...explainProblems(`${u.id}.explain`, u.explain))
  }
  for (const w of data.wordFormation ?? []) {
    if (seen.has(w.id)) out.push(`${w.id}: duplicate id`)
    seen.add(w.id)
  }
  out.push(...wordFormationProblems(data.wordFormation ?? [], knownIds, words))
  return out
}

/**
 * 語形成 items: the word is the affix plus the stem (in writing and in kana), the answer
 * option is the affix, and the sentence contains the word once as {word|reading}.
 * `isWord` (JMdict, when the sources are present) checks that no wrong option makes a word.
 */
export function wordFormationProblems(
  items: readonly WordFormation[],
  knownIds: ReadonlySet<string>,
  words?: ReadonlyMap<string, UsageWord>,
  isWord?: (w: string) => boolean,
): string[] {
  const out: string[] = []
  const ids = new Set<string>()
  const tested = new Set<string>()
  for (const w of items) {
    if (ids.has(w.id)) out.push(`${w.id}: duplicate id`)
    ids.add(w.id)
    if (tested.has(w.word)) out.push(`${w.id}: ${w.word} is tested twice`)
    tested.add(w.word)
    if (!knownIds.has(w.stem)) out.push(`${w.id}: unknown stem ${w.stem}`)
    const prefix = w.position === 'prefix'
    const stem = words?.get(w.stem)
    if (stem) {
      const word = prefix ? w.affix + stem.word : stem.word + w.affix
      const reading = prefix ? w.affixReading + stem.reading : stem.reading + w.affixReading
      if (word !== w.word || reading !== w.reading) out.push(`${w.id}: ${w.word} (${w.reading}) is not ${w.affix} (${w.affixReading}) + ${stem.word} (${stem.reading})`)
    }
    if (w.options[w.answer] !== w.affix) out.push(`${w.id}: the answer option is not ${w.affix}`)
    if (new Set(w.options).size !== 4) out.push(`${w.id}: options are not all different`)
    if (isWord && stem) {
      w.options.forEach((o, i) => {
        if (i !== w.answer && isWord(prefix ? o + stem.word : stem.word + o)) out.push(`${w.id}: wrong option ${o} also makes a word`)
      })
    }
    out.push(...markupProblems(`${w.id}.sentence`, w.sentence))
    const group = `{${w.word}|${w.reading}}`
    if (w.sentence.split(group).length !== 2) out.push(`${w.id}.sentence: write the word exactly once as ${group}`)
    if (!/[。？！]$/.test(stripFurigana(w.sentence))) out.push(`${w.id}.sentence: end the sentence with 。, ？ or ！`)
    out.push(...localizedProblems(`${w.id}.translation`, w.translation))
    out.push(...localizedProblems(`${w.id}.explain`, w.explain))
  }
  return out
}

// ---------- conjugation reference ----------

const RUBY_GROUP = /\{([^{}|]+)\|([^{}|]+)\}/g
/** Kanji of grammar terms that may stand without furigana inside 「」 in Chinese text (ます形, 名詞＋する). */
const TERM_KANJI = /[形名詞]/g

/**
 * Japanese quoted in the explanations must carry furigana on every kanji, or, when `level` is
 * given, on every kanji above that level (listed at a harder level or not listed at all).
 */
export function proseProblems(label: string, loc: Localized, sameQuotes = true, level?: Level): string[] {
  const out = localizedProblems(label, { en: loc.en.replace(RUBY_GROUP, '$1'), zhHant: loc.zhHant.replace(RUBY_GROUP, '$1') })
  for (const [lang, value] of [['en', loc.en], ['zhHant', loc.zhHant]] as const) {
    for (const m of value.matchAll(RUBY_GROUP)) {
      if (!hasKanji(m[1])) out.push(`${label}.${lang}: ruby base has no kanji: ${m[0]}`)
      if (!/^[぀-ゟ]+$/.test(m[2])) out.push(`${label}.${lang}: reading is not hiragana: ${m[0]}`)
    }
    const bare = value.replace(RUBY_GROUP, '')
    if (/[{}|]/.test(bare)) out.push(`${label}.${lang}: malformed furigana braces`)
    // (Chinese words in an English text, for readers of Chinese, stand in 『』.)
    const japanese = lang === 'en' ? bare.replace(/『[^『』]*』/g, '') : (bare.match(/「[^」]*」/g) ?? []).join('').replace(TERM_KANJI, '')
    if (level) {
      const above = kanjiAboveLevel(japanese, level)
      if (above.length) out.push(`${label}.${lang}: kanji above ${level} without furigana in quoted Japanese: ${above.join('')}`)
    } else if (hasKanji(japanese)) out.push(`${label}.${lang}: kanji without furigana in quoted Japanese`)
    if (lang === 'zhHant' && sameQuotes) {
      const en = [...loc.en.matchAll(RUBY_GROUP)].map((m) => m[0]).sort()
      const zh = [...value.matchAll(RUBY_GROUP)].map((m) => m[0]).sort()
      if (en.join() !== zh.join()) out.push(`${label}: the English and Chinese texts quote different Japanese words`)
    }
  }
  return out
}

function isLocalized(v: unknown): v is Localized {
  return typeof v === 'object' && v !== null && typeof (v as Localized).en === 'string' && typeof (v as Localized).zhHant === 'string'
}

function eachLocalized(value: unknown, path: string, visit: (label: string, loc: Localized) => void): void {
  if (isLocalized(value)) visit(path, value)
  else if (Array.isArray(value)) value.forEach((v, i) => eachLocalized(v, `${path}[${i}]`, visit))
  else if (typeof value === 'object' && value !== null) {
    for (const [k, v] of Object.entries(value)) eachLocalized(v, path ? `${path}.${k}` : k, visit)
  }
}

export function conjReferenceProblems(ref: ConjReference, knownIds: ReadonlySet<string>): string[] {
  const out: string[] = []
  eachLocalized(ref, '', (label, loc) => {
    // Meanings of words are plain glosses; everything else is prose that may quote Japanese.
    if (label.endsWith('.meaning')) out.push(...localizedProblems(label, loc))
    else out.push(...proseProblems(label, loc))
  })

  const conjugates = (label: string, w: { word: string; reading: string }, group: ConjGroup) => {
    for (const form of formsFor(group)) {
      if (!conjugate(w.word, w.reading, group, form)) {
        out.push(`${label}: ${w.word} has no ${form} form in group ${group}`)
      }
    }
  }
  const checkGrammar = (label: string, ids: readonly string[]) => {
    for (const id of ids) if (!knownIds.has(id)) out.push(`${label}: unknown grammar point ${id}`)
    if (new Set(ids).size !== ids.length) out.push(`${label}: duplicate grammar point`)
  }

  ref.groups.forEach((g, i) => {
    if (g.group !== i + 1) out.push(`groups[${i}]: expected group ${i + 1}`)
    for (const w of g.examples) conjugates(`groups[${i}]`, w, g.group)
  })

  if (ref.forms.map((f) => f.form).join() !== VERB_FORMS.join()) out.push('forms: must list every verb form once, in teaching order')
  for (const f of ref.forms) {
    conjugates(`forms.${f.form}.examples.g1`, f.examples.g1, 1)
    conjugates(`forms.${f.form}.examples.g2`, f.examples.g2, 2)
    checkGrammar(`forms.${f.form}.grammar`, f.grammar)
  }

  const seen = new Set<string>()
  for (const v of ref.lookalikes.verbs) {
    const label = `lookalikes ${v.word}`
    if (seen.has(v.word)) out.push(`${label}: listed twice`)
    seen.add(v.word)
    if (!looksIchidan(v.reading)) out.push(`${label}: does not look like a Group 2 verb`)
    if (!conjugate(v.word, v.reading, 1, 'masu')?.reading.endsWith('ります')) out.push(`${label}: is not a Group 1 verb ending in る`)
  }
  ref.lookalikes.pairs.forEach((p, i) => {
    if (p.g1.reading !== p.g2.reading) out.push(`lookalikes.pairs[${i}]: the two verbs must sound the same`)
    conjugates(`lookalikes.pairs[${i}].g1`, p.g1, 1)
    conjugates(`lookalikes.pairs[${i}].g2`, p.g2, 2)
  })

  const endings = ref.teTa.rows.flatMap((r) => r.endings)
  if ([...endings].sort().join() !== [...GODAN_ENDINGS].sort().join()) out.push('teTa: rows must cover each Group 1 ending exactly once')
  for (const row of ref.teTa.rows) {
    for (const w of row.examples) {
      const te = conjugate(w.word, w.reading, 1, 'te')
      const ta = conjugate(w.word, w.reading, 1, 'ta')
      if (!row.endings.includes(w.word.slice(-1))) out.push(`teTa: ${w.word} does not end in ${row.endings.join(' / ')}`)
      if (!te || te.exception || !te.word.endsWith(row.te)) out.push(`teTa: ${w.word} does not become 〜${row.te}`)
      if (!ta || ta.exception || !ta.word.endsWith(row.ta)) out.push(`teTa: ${w.word} does not become 〜${row.ta}`)
    }
  }

  for (const v of ref.honorific.verbs) {
    if (conjugate(v.word, v.reading, 1, 'masu')?.exception !== 'honorific') out.push(`honorific ${v.word}: is not one of the honorific verbs`)
  }

  if (ref.adjectives.forms.map((f) => f.form).join() !== ADJ_FORMS.join()) out.push('adjectives.forms: must list every adjective form once, in order')
  for (const f of ref.adjectives.forms) checkGrammar(`adjectives.forms.${f.form}.grammar`, f.grammar)
  conjugates('adjectives.types.i.example', ref.adjectives.types.i.example, 'i')
  conjugates('adjectives.types.na.example', ref.adjectives.types.na.example, 'na')
  return out
}

// =====================================================================
// Modules beyond vocabulary and grammar
// =====================================================================

/** Problems in one piece of Japanese written in furigana markup. */
export function jaProblems(label: string, markup: string): string[] {
  return markupProblems(label, markup)
}

function plainLength(parts: readonly string[]): number {
  return [...stripFurigana(parts.join('')).replace(/[\s　]/g, '')].length
}

function distinct(label: string, options: readonly string[]): string[] {
  return new Set(options.map(stripFurigana)).size === options.length ? [] : [`${label}: options are not all different`]
}

function lineProblems(label: string, line: { ja: string; en: string; zhHant: string }): string[] {
  return [...jaProblems(`${label}.ja`, line.ja), ...zhProblems(`${label}.zhHant`, line.zhHant, true)]
}

// ---------- topics ----------

/** A topic needs at least this many quiz questions at each level it is taught. */
export const MIN_TOPIC_QUIZ = 8

/**
 * Verbs with a kanji that a question may explain itself, with the reading, before a lesson teaches them. Each has a reason:
 * - 診る (an N3 word): a doctor examining someone. 見る, which is taught, would be the wrong kanji there.
 */
const KANJI_GLOSSES: Readonly<Record<string, string>> = { 診る: '{診|み}る' }

export function topicLevelProblems(file: TopicLevel): string[] {
  const out: string[] = []
  const prefix = `${file.level.toLowerCase()}-q-${file.topic}-`
  const sections = new Set<string>()
  const quizIds = new Set<string>()
  const prose = (label: string, loc: Localized) => out.push(...proseProblems(label, loc, false))
  for (const s of file.sections) {
    const at = `section ${s.id}`
    if (sections.has(s.id)) out.push(`${at}: duplicate section id`)
    sections.add(s.id)
    prose(`${at}.title`, s.title)
    s.blocks.forEach((b, i) => {
      const label = `${at}.blocks[${i}] (${b.type})`
      if (b.type === 'text') prose(label, b.text)
      else if (b.type === 'examples') {
        b.items.forEach((ex, j) => {
          out.push(...lineProblems(`${label}[${j}]`, ex))
          if (ex.note) prose(`${label}[${j}].note`, ex.note)
        })
      } else if (b.type === 'table') {
        if (b.caption) prose(`${label}.caption`, b.caption)
        b.head.forEach((h, j) => prose(`${label}.head[${j}]`, h))
        b.rows.forEach((row, j) => {
          if (row.length !== b.head.length) out.push(`${label}.rows[${j}]: has ${row.length} cells, the head has ${b.head.length}`)
          row.forEach((c, k) => {
            if (typeof c === 'string') out.push(...jaProblems(`${label}.rows[${j}][${k}]`, c))
            else prose(`${label}.rows[${j}][${k}]`, c)
          })
        })
      } else if (b.type === 'terms') {
        b.items.forEach((it, j) => {
          out.push(...jaProblems(`${label}[${j}].ja`, it.ja))
          prose(`${label}[${j}].meaning`, it.meaning)
          if (it.note) prose(`${label}[${j}].note`, it.note)
        })
      } else if (b.type === 'pairs') {
        b.items.forEach((it, j) => {
          for (const w of [it.a, it.b]) {
            out.push(...jaProblems(`${label}[${j}].ja`, w.ja))
            prose(`${label}[${j}].meaning`, w.meaning)
          }
          if (stripFurigana(it.a.ja) === stripFurigana(it.b.ja)) out.push(`${label}[${j}]: the two are the same`)
        })
      } else if (b.type === 'dialogue') {
        b.lines.forEach((l, j) => out.push(...lineProblems(`${label}[${j}]`, l)))
      } else {
        b.items.forEach((it, j) => {
          if (!/^[぀-ゟ゠-ヿ]+$/.test(it.reading)) out.push(`${label}[${j}]: reading must be kana`)
          else if (it.accent > moras(it.reading).length) out.push(`${label}[${j}]: accent ${it.accent} is past the end of ${it.reading}`)
          prose(`${label}[${j}].meaning`, it.meaning)
        })
      }
    })
    for (const q of s.quiz) {
      const label = `quiz ${q.id}`
      if (!q.id.startsWith(prefix)) out.push(`${label}: id must start with ${prefix}`)
      if (quizIds.has(q.id)) out.push(`${label}: duplicate id`)
      quizIds.add(q.id)
      if (!q.ask && !q.ja) out.push(`${label}: needs "ask" or "ja"`)
      if (q.hear && q.options[q.answer] !== q.hear) out.push(`${label}: what is heard must be the right option`)
      if (q.ask) prose(`${label}.ask`, q.ask)
      if (q.ja) {
        out.push(...jaProblems(`${label}.ja`, q.ja))
        if (q.ja.split(BLANK).length > 2) out.push(`${label}.ja: more than one ${BLANK}`)
      }
      if (q.answer >= q.options.length) out.push(`${label}: answer is not one of the options`)
      const japanese = q.options.filter((o): o is string => typeof o === 'string')
      if (japanese.length) {
        japanese.forEach((o, j) => out.push(...jaProblems(`${label}.options[${j}]`, o)))
        out.push(...distinct(label, japanese))
      } else {
        const locs = q.options as Localized[]
        locs.forEach((o, j) => prose(`${label}.options[${j}]`, o))
        if (new Set(locs.map((o) => o.en)).size !== locs.length || new Set(locs.map((o) => o.zhHant)).size !== locs.length) {
          out.push(`${label}: options are not all different`)
        }
      }
      if (q.translation) out.push(...localizedProblems(`${label}.translation`, q.translation))
      // A word list explains simple kana words the first steps have not taught yet; it is shown with the question.
      const filled = (q.ja ?? '').replace(BLANK, japanese[q.answer] ?? '')
      const asked = [filled, ...japanese, q.ask?.en ?? ''].join('')
      q.gloss?.forEach((g, j) => {
        const kanji = stripFurigana(g.ja)
        if (KANJI_GLOSSES[kanji] === g.ja) {
          if (!stripFurigana(asked).includes(kanji.slice(0, -1))) out.push(`${label}.gloss[${j}]: 「${g.ja}」 is not used in the question`)
        } else if (!/^[ぁ-ゖァ-ヺー]+$/.test(g.ja)) out.push(`${label}.gloss[${j}]: 「${g.ja}」 must be a kana word (a word written with kanji has to be taught first)`)
        else if (!asked.includes(g.ja)) out.push(`${label}.gloss[${j}]: 「${g.ja}」 is not used in the question`)
        out.push(...localizedProblems(`${label}.gloss[${j}].meaning`, g.meaning))
      })
      prose(`${label}.explain`, q.explain)
      if (q.read !== undefined && stripFurigana(q.ja ?? '').split(q.read).length !== 2) out.push(`${label}.read: 「${q.read}」 must stand once in "ja"`)
      // Kanji that match the right option: a person has to say whether they give the answer away.
      if (q.free === undefined && s.for !== 'other' && japanese.length && isFreeByKanji(`${q.ja ?? ''} ${q.ask?.zhHant ?? ''}`, japanese, q.answer))
        out.push(`${label}: its kanji match the right option. Can a reader of Chinese answer it without Japanese? Set "free" to true or false`)
    }
  }
  for (const reader of ['chinese', 'other'] as const) {
    const n = topicSections(file.sections, reader).reduce((sum, s) => sum + s.quiz.length, 0)
    if (n < MIN_TOPIC_QUIZ) out.push(`needs at least ${MIN_TOPIC_QUIZ} quiz questions for each reader (has ${n} for ${reader})`)
  }
  return out
}

// ---------- kanji ----------

/** content/kanji/<level>/notes.json: what is written by hand for each kanji. */
export const KanjiNotesSchema = z.strictObject({
  /** In teaching order (ten kanji per lesson). */
  kanji: z
    .array(
      z.strictObject({
        char: text,
        /** The readings worth learning at this level, chosen from base.json. */
        on: z.array(text),
        kun: z.array(text),
        /** One to four of the English meanings in base.json. */
        en: z.array(text).min(1).max(4),
        zh: z.array(text).min(1).max(4),
        tw: text.optional(),
        /**
         * How it differs from Chinese (src/lib/readerPath.ts); every tag that applies, none for the same as in
         * Chinese. `formDiffers`: the Taiwan form in `tw`. `japanOnly`: a kanji made in Japan (KOKUJI).
         * `meaningDiffers`: both of two judges found that the kanji's own main meaning differs (走, 湯). A word that
         * misleads does not tag its kanji; it is a false friend itself (`falseFriends`, content/vocab/false-friends.json).
         */
        tags: z.array(z.enum(KANJI_TAGS)),
        note: LocalizedSchema.optional(),
      }),
    )
    .min(1),
  falseFriends: z.array(FalseFriendSchema),
})
export type KanjiNotes = z.infer<typeof KanjiNotesSchema>

/**
 * OpenCC's Japanese shinjitai → Taiwan table (opencc-js, Apache-2.0) gives an old form for these kanji that
 * Taiwan does not use (研 → 硏), or another character altogether (喫 → 吃, 鮎 → 鯰): Taiwan writes them as Japan does.
 */
export const OPENCC_TAIWAN_SAME = new Set([...'研真緒瓶並郎衛併慎即概岳翻鎮晃褒槙萌喫鮎凜'])
const openccTw = OpenCC.Converter({ from: 'jp', to: 'tw' })

/** Kanji made in Japan (国字) that Chinese has not taken over (搾, as 榨, it has). */
export const KOKUJI = new Set([...'込働畑匂峠塀枠笹凪匁柾麿栃辻凧榊俣杢椛樫躾'])

/** The tags agree with the Taiwan form and with the list of kanji made in Japan. */
export function tagProblems(k: Pick<KanjiNotes['kanji'][number], 'char' | 'tw' | 'tags'>): string[] {
  const label = `kanji ${k.char}`
  const out: string[] = []
  const has = (t: KanjiTag) => k.tags.includes(t)
  if (k.tags.join() !== KANJI_TAGS.filter(has).join()) out.push(`${label}: tags must be in the order ${KANJI_TAGS.join(', ')}, each once`)
  if (has('japanOnly') !== KOKUJI.has(k.char)) out.push(`${label}: "japanOnly" is for the kanji made in Japan (KOKUJI in scripts/lib/checks.ts), and for all of them`)
  // The "tw" of a kanji made in Japan is the nearest Chinese character, not another form of it.
  if (has('japanOnly') && has('formDiffers')) out.push(`${label}: a kanji made in Japan has no Taiwan form, so no "formDiffers"`)
  if (has('formDiffers') && !k.tw) out.push(`${label}: "formDiffers" needs "tw", the Taiwan form`)
  if (k.tw && !has('formDiffers') && !has('japanOnly')) out.push(`${label}: written ${k.tw} in Taiwan, so it needs the tag "formDiffers"`)
  // Cross-check with OpenCC: a kanji it writes differently needs "tw", or a place on the list of the ones Taiwan writes as Japan does.
  const cc = openccTw(k.char)
  if (cc !== k.char && !k.tw && !OPENCC_TAIWAN_SAME.has(k.char))
    out.push(`${label}: OpenCC writes it ${cc} in Taiwan: add "tw", or add it to OPENCC_TAIWAN_SAME if Taiwan writes it as Japan does`)
  return out
}

export function kanjiNotesProblems(notes: KanjiNotes, base: readonly BaseKanji[]): string[] {
  const out: string[] = []
  const byChar = new Map(base.map((b) => [b.char, b]))
  const seen = new Set<string>()
  for (const k of notes.kanji) {
    const label = `kanji ${k.char}`
    const b = byChar.get(k.char)
    if (!b) {
      out.push(`${label}: not in base.json`)
      continue
    }
    if (seen.has(k.char)) out.push(`${label}: listed twice`)
    seen.add(k.char)
    for (const r of k.on) if (!b.on.includes(r)) out.push(`${label}: on reading ${r} is not in base.json (${b.on.join(' ')})`)
    for (const r of k.kun) if (!b.kun.includes(r)) out.push(`${label}: kun reading ${r} is not in base.json (${b.kun.join(' ')})`)
    if (k.on.length + k.kun.length === 0) out.push(`${label}: needs at least one reading`)
    const en = b.en.map((m) => m.toLowerCase())
    for (const m of k.en) if (!en.includes(m.toLowerCase())) out.push(`${label}: English meaning "${m}" is not in base.json (${b.en.join('; ')})`)
    k.zh.forEach((m, i) => out.push(...zhProblems(`${label}.zh[${i}]`, m, false)))
    const japaneseForm = NOT_TRADITIONAL.has(k.char)
    if (japaneseForm && !k.tw) out.push(`${label}: the Taiwan form differs, add "tw"`)
    if (k.tw) {
      if ([...k.tw].length !== 1 || k.tw === k.char) out.push(`${label}: "tw" must be one character different from ${k.char}`)
      else if (NOT_TRADITIONAL.has(k.tw)) out.push(`${label}: "tw" ${k.tw} is not a Traditional Chinese character`)
      if (!k.note) out.push(`${label}: explain the difference from ${k.tw} in "note"`)
    }
    if (k.note) out.push(...proseProblems(`${label}.note`, k.note, false))
    out.push(...tagProblems(k))
  }
  for (const b of base) if (!seen.has(b.char)) out.push(`kanji ${b.char}: missing`)
  notes.falseFriends.forEach((f, i) => {
    out.push(...jaProblems(`falseFriends[${i}].ja`, f.ja))
    out.push(...proseProblems(`falseFriends[${i}].meaning`, f.meaning, false))
    out.push(...proseProblems(`falseFriends[${i}].note`, f.note, false))
  })
  return out
}

export function kanjiFileProblems(
  file: KanjiFile,
  vocab: ReadonlyMap<string, VocabItem>,
  strokes: Readonly<Record<string, string[]>> | undefined,
): string[] {
  const out: string[] = []
  const lv = file.level.toLowerCase()
  const ids = new Set<string>()
  const chars = new Set<string>()
  for (const k of file.kanji) {
    const label = `${k.id} ${k.char}`
    if (!k.id.startsWith(lv) || k.level !== file.level) out.push(`${label}: id / level do not match the file`)
    if (ids.has(k.id) || chars.has(k.char)) out.push(`${label}: duplicate`)
    ids.add(k.id)
    chars.add(k.char)
    if (k.on.length + k.kun.length === 0) out.push(`${label}: no readings`)
    k.meanings.zhHant.forEach((m, i) => out.push(...zhProblems(`${label}.meanings.zhHant[${i}]`, m, false)))
    if (k.note) out.push(...proseProblems(`${label}.note`, k.note, false))
    for (const id of k.compounds) {
      const v = vocab.get(id)
      if (!v) out.push(`${label}: unknown word ${id}`)
      else if (!v.word.includes(k.char)) out.push(`${label}: ${v.word} does not contain the kanji`)
    }
    const paths = strokes?.[k.char]
    if (!paths) out.push(`${label}: no stroke-order data (run npm run data:strokes)`)
    else if (paths.length !== k.strokes) out.push(`${label}: ${paths.length} stroke paths but stroke count ${k.strokes}`)
  }
  const lessons = [...new Set(file.kanji.map((k) => k.lesson))].sort((a, b) => a - b)
  if (lessons.some((l, i) => l !== i + 1)) out.push('lesson numbers are not 1..n')
  file.falseFriends.forEach((f, i) => {
    out.push(...jaProblems(`falseFriends[${i}].ja`, f.ja))
    out.push(...proseProblems(`falseFriends[${i}].meaning`, f.meaning, false))
    out.push(...proseProblems(`falseFriends[${i}].note`, f.note, false))
  })
  return out
}

// ---------- reading ----------

/** Approximate length in characters the official test description gives for each format. */
export const READING_LENGTH: Record<Level, Partial<Record<ReadingFormat, number>>> = {
  N5: { short: 80, medium: 250, info: 250 },
  N4: { short: 150, medium: 450, info: 400 },
  N3: { short: 175, medium: 350, long: 550, info: 600 },
  N2: { short: 200, medium: 500, integrated: 600, thematic: 900, info: 700 },
  N1: { short: 200, medium: 500, long: 1000, integrated: 600, thematic: 1000, info: 700 },
}

function questionProblems(label: string, q: { q?: string; options: string[]; explain: Localized }): string[] {
  const out: string[] = []
  if (q.q !== undefined) out.push(...jaProblems(`${label}.q`, q.q))
  q.options.forEach((o, i) => out.push(...jaProblems(`${label}.options[${i}]`, o)))
  out.push(...distinct(label, q.options))
  out.push(...proseProblems(`${label}.explain`, q.explain, false))
  return out
}

export function passageProblems(p: ReadingPassage, level: Level): string[] {
  const out: string[] = []
  if (!p.id.startsWith(level.toLowerCase())) out.push('id does not match the level')
  if (!READING_FORMATS_BY_LEVEL[level].includes(p.format)) out.push(`the ${level} test has no "${p.format}" reading`)
  out.push(...localizedProblems('title', p.title), ...localizedProblems('translation', p.translation))
  p.text.forEach((t, i) => out.push(...jaProblems(`text[${i}]`, t)))
  p.textB?.forEach((t, i) => out.push(...jaProblems(`textB[${i}]`, t)))
  if ((p.format === 'integrated') !== (p.textB !== undefined)) out.push('"textB" is for integrated comprehension, and required there')
  if ((p.format === 'info') !== (p.notice !== undefined)) out.push('"notice" is for information retrieval, and required there')
  if (p.format !== 'info' && p.text.length === 0) out.push('text is empty')
  const material = [...p.text, ...(p.textB ?? [])]
  if (p.notice) {
    out.push(...jaProblems('notice.title', p.notice.title))
    p.notice.lines.forEach((t, i) => out.push(...jaProblems(`notice.lines[${i}]`, t)))
    const table = p.notice.table
    if (table) {
      table.head.forEach((t, i) => out.push(...jaProblems(`notice.table.head[${i}]`, t)))
      table.rows.forEach((row, i) => {
        if (row.length !== table.head.length) out.push(`notice.table.rows[${i}]: has ${row.length} cells, the head has ${table.head.length}`)
        row.forEach((t, j) => out.push(...jaProblems(`notice.table.rows[${i}][${j}]`, t)))
      })
    }
    if (p.notice.lines.length === 0 && !table) out.push('notice has no lines and no table')
    material.push(p.notice.title, ...p.notice.lines, ...(table ? [...table.head, ...table.rows.flat()] : []))
  }
  const target = READING_LENGTH[level][p.format]
  const length = plainLength(material)
  if (target && (length < target * 0.6 || length > target * 1.5)) {
    out.push(`the text is ${length} characters; the test uses about ${target} (allowed ${Math.ceil(target * 0.6)}–${Math.floor(target * 1.5)})`)
  }
  p.glossary.forEach((g, i) => {
    out.push(...jaProblems(`glossary[${i}].ja`, g.ja))
    out.push(...localizedProblems(`glossary[${i}].meaning`, g.meaning))
    if (!stripFurigana(material.join('') + p.questions.map((q) => q.q + q.options.join('')).join('')).includes(stripFurigana(g.ja))) {
      out.push(`glossary[${i}]: ${stripFurigana(g.ja)} is not in the text as written (use the form that appears)`)
    }
  })
  p.questions.forEach((q, i) => out.push(...questionProblems(`questions[${i}]`, q)))
  return out
}

export function clozeProblems(c: Cloze, level: Level): string[] {
  const out: string[] = []
  if (!c.id.startsWith(level.toLowerCase())) out.push('id does not match the level')
  out.push(...localizedProblems('title', c.title), ...localizedProblems('translation', c.translation))
  c.text.forEach((t, i) => out.push(...jaProblems(`text[${i}]`, t)))
  const whole = stripFurigana(c.text.join(''))
  c.blanks.forEach((b, i) => {
    const count = whole.split(clozeMark(i + 1)).length - 1
    if (count !== 1) out.push(`the text must contain ${clozeMark(i + 1)} exactly once (found ${count})`)
    out.push(...questionProblems(`blanks[${i}]`, b))
  })
  if (whole.includes(clozeMark(c.blanks.length + 1))) out.push(`the text has more blanks than "blanks" has answers`)
  return out
}

// ---------- listening ----------

export function listeningProblems(it: ListeningItem, level: Level): string[] {
  const out: string[] = []
  if (!it.id.startsWith(level.toLowerCase())) out.push('id does not match the level')
  if (!LISTENING_FORMATS_BY_LEVEL[level].includes(it.format)) out.push(`the ${level} test has no "${it.format}" listening`)
  out.push(...localizedProblems('title', it.title), ...localizedProblems('translation', it.translation))
  out.push(...proseProblems('explain', it.explain, false))
  if (it.setup) out.push(...jaProblems('setup', it.setup))
  if (it.question) out.push(...jaProblems('question', it.question))
  it.script.forEach((l, i) => out.push(...jaProblems(`script[${i}]`, l.ja)))
  it.options.forEach((o, i) => out.push(...jaProblems(`options[${i}]`, o)))
  out.push(...distinct('options', it.options))
  if (it.answer >= it.options.length) out.push('answer is not one of the options')
  if (it.gloss) {
    if (!['N3', 'N2', 'N1'].includes(level)) out.push(`gloss: ${level} listening uses only taught words; a gloss is for N3–N1`)
    const heard = stripFurigana([it.setup ?? '', it.question ?? '', ...it.script.map((l) => l.ja), ...it.options].join(''))
    it.gloss.forEach((g, i) => {
      out.push(...jaProblems(`gloss[${i}].ja`, g.ja))
      out.push(...localizedProblems(`gloss[${i}].meaning`, g.meaning))
      if (!heard.includes(stripFurigana(g.ja))) out.push(`gloss[${i}]: ${stripFurigana(g.ja)} is not in the item as written (use the form that appears)`)
    })
  }
  const want = (cond: boolean, message: string) => {
    if (!cond) out.push(`${it.format}: ${message}`)
  }
  if (it.format === 'quick') {
    want(!it.setup && !it.question, 'no setup or question, only the one line that is answered')
    want(it.script.length === 1, 'script is exactly one line')
    want(it.options.length === 3, 'three spoken replies')
  } else if (it.format === 'utterance') {
    want(!!it.setup && !it.question, 'setup describes the situation and ends with the question; no separate "question"')
    want(it.script.length === 0, 'script is empty (the choices are what is said)')
    want(it.options.length === 3, 'three spoken choices')
  } else {
    want(!!it.setup && !!it.question, 'needs setup and question')
    want(it.script.length >= 2, 'script needs at least two lines')
    want(it.options.length === 4, 'four choices')
    want(it.script.every((l) => l.speaker !== 'N'), 'the narrator does not speak inside the conversation')
  }
  return out
}

// ---------- JLPT guide ----------

export function guideProblems(guide: Guide): string[] {
  const out: string[] = []
  eachLocalized(guide, '', (label, loc) => out.push(...proseProblems(label, loc, false)))
  if (guide.levels.map((l) => l.level).join() !== 'N5,N4,N3,N2,N1') out.push('levels: list N5, N4, N3, N2, N1 in that order')
  if (guide.itemTypes.map((t) => t.id).join() !== ITEM_TYPES.join()) out.push('itemTypes: list every type once, in the official order')
  for (const t of guide.itemTypes) {
    out.push(...jaProblems(`itemTypes.${t.id}.ja`, t.ja))
    if (t.section !== ITEM_SKILL[t.id]) out.push(`itemTypes.${t.id}: section should be ${ITEM_SKILL[t.id]}`)
  }
  for (const l of guide.levels) {
    const max = l.scoring.reduce((n, s) => n + s.max, 0)
    if (max !== l.total.max) out.push(`${l.level}: scoring sections add up to ${max}, not ${l.total.max}`)
    for (const id of Object.keys(l.mock) as ItemType[]) {
      if (!guide.itemTypes.find((t) => t.id === id)?.levels.includes(l.level)) out.push(`${l.level}.mock: the ${l.level} test has no ${id} items`)
    }
  }
  return out
}

// ---------- study path ----------

export type { PathNeeds } from './pathCoverage.ts'

/** Every lesson and module of the level must be on the path exactly once (scripts/lib/pathCoverage.ts). */
export function pathProblems(path: PathFile, needs: PathNeeds): string[] {
  const out: string[] = coverageProblems(pathCoverage(path, needs), path.level)
  if (new Set(path.stages.map((s) => s.id)).size !== path.stages.length) out.push('duplicate stage id')
  out.push(...lessonOrderProblems(path, needs.namedVocab ?? []))
  for (const s of path.stages) {
    out.push(...localizedProblems(`stage ${s.id}.title`, s.title), ...proseProblems(`stage ${s.id}.about`, s.about, false))
  }
  return out
}

/**
 * Lessons of each kind come in number order on the path, so the learner never sees "Lesson 37"
 * before "Lesson 1". The first named vocabulary lesson (shown by its name, numbered last) comes before
 * every numbered one; the others stand anywhere after it, in order.
 */
export function lessonOrderProblems(path: PathFile, namedVocab: readonly number[]): string[] {
  const out: string[] = []
  const steps = path.stages.flatMap((s) => s.steps)
  for (const kind of ['vocab', 'grammar', 'kanji'] as const) {
    const lessons = steps.flatMap((s) => (s.kind === kind ? [s.lesson] : []))
    const named = kind === 'vocab' ? namedVocab : []
    const numbered = lessons.filter((n) => !named.includes(n))
    for (let i = 1; i < numbered.length; i++) {
      if (numbered[i] < numbered[i - 1]) out.push(`step ${kind}:${numbered[i]} comes after ${kind}:${numbered[i - 1]}; keep ${kind} lessons in number order`)
    }
    const firstNumbered = lessons.findIndex((n) => !named.includes(n))
    const namedSteps = lessons.filter((n) => named.includes(n))
    for (let i = 1; i < namedSteps.length; i++) {
      if (namedSteps[i] < namedSteps[i - 1]) out.push(`step ${kind}:${namedSteps[i]} comes after ${kind}:${namedSteps[i - 1]}; keep the named lessons in order`)
    }
    for (const n of [...named].sort((a, b) => a - b).slice(0, 1)) {
      const at = lessons.indexOf(n)
      if (at > firstNumbered && firstNumbered >= 0) out.push(`step ${kind}:${n} is a named lesson and must come before ${kind}:${lessons[firstNumbered]}`)
    }
  }
  return out
}

// ---------- topic index ----------

export function topicIndexProblems(index: TopicIndex, topics: readonly string[]): string[] {
  const out: string[] = []
  if (index.map((t) => t.id).join() !== topics.join()) out.push('list every topic once, in the order of TOPICS')
  for (const t of index) {
    out.push(...jaProblems(`${t.id}.ja`, t.ja))
    out.push(...proseProblems(`${t.id}.title`, t.title, false))
    out.push(...proseProblems(`${t.id}.summary`, t.summary, false))
  }
  return out
}

// ---------- kana ----------

const KANA_ONLY = /^[ぁ-ゟ゠-ヿ]+$/

export function kanaNotesProblems(notes: KanaNotes): string[] {
  const out: string[] = []
  eachLocalized(notes, '', (label, loc) => {
    // Example glosses are plain translations; everything else is prose.
    if (/examples\[\d+\]$/.test(label)) out.push(...zhProblems(`${label}.zhHant`, loc.zhHant, false))
    else out.push(...proseProblems(label, loc, false))
  })
  if (notes.groups.map((g) => g.id).join() !== KANA_GROUPS.join()) out.push('groups: list every group once, in chart order')
  for (const g of notes.groups) {
    out.push(...jaProblems(`groups.${g.id}.ja`, g.ja))
    g.examples.forEach((e, i) => out.push(...jaProblems(`groups.${g.id}.examples[${i}].ja`, e.ja)))
  }
  notes.lookAlike.forEach((l, i) => {
    for (const c of l.chars) if (!KANA_ONLY.test(c)) out.push(`lookAlike[${i}]: ${c} is not kana`)
  })
  notes.typing.forEach((t, i) => {
    if (!/^[a-z-]+$/.test(t.keys)) out.push(`typing[${i}].keys: write the keys in lower-case romaji`)
    if (!KANA_ONLY.test(t.kana)) out.push(`typing[${i}].kana: not kana`)
    else if (toKana(t.keys, { IMEMode: true }) !== t.kana) out.push(`typing[${i}]: typing ${t.keys} gives ${toKana(t.keys, { IMEMode: true })}, not ${t.kana}`)
  })
  return out
}

/** 十 read じゅう before a counter (三十ページ, 十回), anywhere in the data: it is じゅっ (or じっ). Also a word and its reading. */
export function tenProblems(data: unknown, label = ''): string[] {
  if (typeof data === 'string') return data.includes('十') ? looseTens(data).map((where) => `${label}: 十 before a counter is read じゅっ, not じゅう: ${where}`) : []
  if (Array.isArray(data)) return data.flatMap((x) => tenProblems(x, label))
  if (!data || typeof data !== 'object') return []
  const { id, word, reading } = data as { id?: unknown; word?: unknown; reading?: unknown }
  const own = typeof id === 'string' ? id : label
  const pair = typeof word === 'string' && typeof reading === 'string' && !word.includes('{') ? tenProblems(`{${word}|${reading}}`, own) : []
  return [...pair, ...Object.values(data).flatMap((x) => tenProblems(x, own))]
}
