/**
 * Content checks shared by `data:check` (one authored batch) and `validate`
 * (everything under src/data). Each function returns a list of problems.
 */
import { z } from 'zod'
import {
  BLANK,
  TAGS,
  type CheckpointData,
  type ConjReference,
  type GrammarPoint,
  type Localized,
  type Pos,
  type VocabItem,
} from '../../src/data/schema.ts'
import { ADJ_FORMS, GODAN_ENDINGS, VERB_FORMS, conjugate, formsFor, looksIchidan, type ConjGroup } from '../../src/lib/conjugate.ts'
import { furiganaProblems, hasKanji, stripFurigana } from '../../src/lib/furigana.ts'
import { wordClassProblems } from '../../src/lib/wordClass.ts'
import { hasBareKana, nonTraditionalChars } from './hanzi.ts'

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
  return out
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
  const out: string[] = []
  v.meanings.zhHant.forEach((m, i) => out.push(...zhProblems(`meanings.zhHant[${i}]`, m, false)))
  out.push(...zhProblems('example.zhHant', v.example.zhHant, false))
  out.push(...furiganaProblems(v.example.ja, v.example.furigana).map((p) => `example: ${p}`))
  out.push(...exampleTargetProblems(v, v.example.ja, v.example.target))
  if (!v.id.startsWith(v.level.toLowerCase())) out.push('id does not match level')
  out.push(...wordClassProblems(v))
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

export function checkpointProblems(data: CheckpointData, knownIds: ReadonlySet<string>): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const checkRefs = (label: string, refs: string[]) => {
    for (const r of refs) if (!knownIds.has(r)) out.push(`${label}: unknown ref ${r}`)
  }
  for (const p of data.paraphrase) {
    if (seen.has(p.id)) out.push(`${p.id}: duplicate id`)
    seen.add(p.id)
    out.push(...furiganaProblems(p.ja, p.furigana).map((m) => `${p.id}: ${m}`))
    p.options.forEach((o, j) => out.push(...markupProblems(`${p.id}.options[${j}]`, o)))
    if (new Set(p.options.map(stripFurigana)).size !== 4) out.push(`${p.id}: options are not all different`)
    out.push(...localizedProblems(`${p.id}.explain`, p.explain))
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
      out.push(...localizedProblems(`${r.id}.questions[${j}].explain`, q.explain))
    })
    checkRefs(r.id, r.refs)
  }
  return out
}

// ---------- conjugation reference ----------

const RUBY_GROUP = /\{([^{}|]+)\|([^{}|]+)\}/g
/** Kanji of grammar terms that may stand without furigana inside 「」 in Chinese text (ます形, 名詞＋する). */
const TERM_KANJI = /[形名詞]/g

/** Japanese quoted in the explanations must carry furigana on every kanji. */
function proseProblems(label: string, loc: Localized): string[] {
  const out = localizedProblems(label, { en: loc.en.replace(RUBY_GROUP, '$1'), zhHant: loc.zhHant.replace(RUBY_GROUP, '$1') })
  for (const [lang, value] of [['en', loc.en], ['zhHant', loc.zhHant]] as const) {
    for (const m of value.matchAll(RUBY_GROUP)) {
      if (!hasKanji(m[1])) out.push(`${label}.${lang}: ruby base has no kanji: ${m[0]}`)
      if (!/^[぀-ゟ]+$/.test(m[2])) out.push(`${label}.${lang}: reading is not hiragana: ${m[0]}`)
    }
    const bare = value.replace(RUBY_GROUP, '')
    if (/[{}|]/.test(bare)) out.push(`${label}.${lang}: malformed furigana braces`)
    const japanese = lang === 'en' ? bare : (bare.match(/「[^」]*」/g) ?? []).join('').replace(TERM_KANJI, '')
    if (hasKanji(japanese)) out.push(`${label}.${lang}: kanji without furigana in quoted Japanese`)
    if (lang === 'zhHant') {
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
