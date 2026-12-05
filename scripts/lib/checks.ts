/**
 * Content checks shared by `data:check` (one authored batch) and `validate`
 * (everything under src/data). Each function returns a list of problems.
 */
import { z } from 'zod'
import {
  BLANK,
  TAGS,
  type CheckpointData,
  type GrammarPoint,
  type Localized,
  type Pos,
  type VocabItem,
} from '../../src/data/schema.ts'
import { furiganaProblems, stripFurigana } from '../../src/lib/furigana.ts'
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
