/**
 * The written questions of the lessons (content/drills/<level>.json): how a draft is read, what every question has to
 * obey, and which lesson it belongs to. scripts/drills.ts is the command, src/lib/drills.ts asks them.
 */
import type { Drill, DrillKind, GrammarFile, Level, Localized, VocabItem } from '../../src/data/schema.ts'
import { DRILL_KINDS, DrillSchema, LEVELS } from '../../src/data/schema.ts'
import { hasKanji, readingOf, replaceRange, stripFurigana } from '../../src/lib/furigana.ts'
import { pathStepKey } from '../../src/lib/path.ts'
import { jaProblems, proseProblems, zodProblems } from './checks.ts'
import { isFree, isFreeByKanji } from './free.ts'
import { drillTexts, featureOf, stepIndex, taughtFrom, teachingSteps, type FormDetector, type FullTokenizer, type GrammarDetector, type LevelData, type Text } from './taught.ts'
import { wordAudit, type Unplaced } from './taughtWords.ts'

/** Where an option goes. */
const BLANK = '（　）'
/** The reason is read at a glance: longer ones would be folded away (components/Feedback.tsx). */
export const WHY_MAX = { en: 130, zhHant: 60 }
/** Kinds a level has: the exam asks 用法 from N4 on, and N5 words are too plain for it. */
export const kindsAt = (level: Level): readonly DrillKind[] => (level === 'N5' ? DRILL_KINDS.filter((k) => k !== 'usage') : DRILL_KINDS)

export interface Items {
  words: ReadonlyMap<string, VocabItem>
  points: ReadonlyMap<string, GrammarFile['points'][number]>
}
export const itemsOf = (levels: readonly LevelData[]): Items => ({
  words: new Map(levels.flatMap((d) => d.vocab.map((v) => [v.id, v] as const))),
  points: new Map(levels.flatMap((d) => d.grammar.points.map((p) => [p.id, p] as const))),
})

const plain = stripFurigana
const isText = (x: unknown): x is string => typeof x === 'string'

/** The whole right sentence of a question, without furigana: two questions never ask the same one. */
export function sentenceOf(d: Pick<Drill, 'kind' | 'parts' | 'bad' | 'right' | 'ja'>): string {
  const right = isText(d.right) ? d.right : ''
  if (d.kind === 'mistake') return plain(d.parts!.map((p, i) => (i === d.bad ? right : p)).join(''))
  if (d.kind === 'usage') return plain(right)
  return plain((d.ja ?? right).replace(BLANK, right))
}

/**
 * The words of a mistake that its correction leaves out: with 「銀行へ行くので」 corrected to 「行くから」 the sentence has lost the
 * bank. Told by the kanji, the katakana words and the longer nouns in kana, because a broken form is no word a tokenizer knows.
 * A word put in the place of another is no loss: only a correction with fewer of them than the mistake is named.
 * (Without a tokenizer, as in the validator, the nouns in kana are left out.)
 */
export function lostWords(d: Drill, tokenizer?: FullTokenizer): string[] {
  if (d.kind !== 'mistake' || !isText(d.right)) return []
  const units = (s: string) => [
    ...(s.match(/[㐀-鿿々]|[ァ-ヶー]{2,}/g) ?? []),
    ...(tokenizer?.tokenize(s) ?? [])
      .filter((t) => t.pos === '名詞' && ['一般', 'サ変接続', '固有名詞'].includes(t.pos_detail_1) && /^[ぁ-ゖー]{3,}$/.test(t.surface_form))
      .map((t) => t.surface_form),
  ]
  const right = plain(d.right)
  const bad = units(plain(d.parts![d.bad!]))
  return bad.length > units(right).length ? bad.filter((w) => !right.includes(w)) : []
}

/** What is wrong with a question, apart from where it stands. */
/**
 * 「{気|き}」唸「け」: a kanji that is said to be read け shows き above it. (`X is け` in English.) A word of more kanji may be
 * named for one of its sounds (「{大切|たいせつ}」唸「せつ」), so only single kanji are looked at.
 */
export function readingSaidProblems(why: Localized): string[] {
  const said = [
    ...why.zhHant.matchAll(/「\{([一-鿿])\|([^}]+)\}」(?:才|也|都|就)?唸(?:成|作)?「([ぁ-んー]+)」/g),
    ...why.en.matchAll(/\{([一-鿿])\|([^}]+)\} is (?:read )?([ぁ-んー]+)(?=[ ,;:.]|$)/g),
  ]
  return said.filter((m) => m[2] !== m[3]).map((m) => `why: ${m[1]} is said to be read ${m[3]}, but shows ${m[2]}`)
}

export function drillProblems(d: Drill, level: Level, items: Items): string[] {
  const parsed = DrillSchema.safeParse(d)
  if (!parsed.success) return zodProblems(parsed.error)
  const out: string[] = []
  const ja = (label: string, s: string) => out.push(...jaProblems(label, s))
  const loc = (label: string, l: Localized, max?: { en: number; zhHant: number }) => {
    out.push(...proseProblems(label, l, false))
    if (max && plain(l.en).length > max.en) out.push(`${label}.en is too long (${plain(l.en).length}, at most ${max.en})`)
    if (max && plain(l.zhHant).length > max.zhHant) out.push(`${label}.zhHant is too long (${plain(l.zhHant).length}, at most ${max.zhHant})`)
  }
  if (d.gloss && d.kind !== 'life') out.push('only a daily-life question may explain words')
  for (const g of d.gloss ?? []) {
    ja('gloss', g.ja)
    loc('gloss', g.meaning)
    // 「温める」 explains 「温めますか」: the part before its ending is enough.
    if (!plain(d.ja ?? '').includes(plain(g.ja).replace(/[ぁ-ん]{1,2}$/, '') || plain(g.ja))) out.push(`「${plain(g.ja)}」 of the gloss is not in "ja"`)
  }
  const need = (...keys: (keyof Drill)[]) => keys.forEach((k) => d[k] === undefined && out.push(`needs "${k}"`))
  const never = (...keys: (keyof Drill)[]) => keys.forEach((k) => d[k] !== undefined && out.push(`has no use for "${k}"`))
  if (!d.id.startsWith(`${level.toLowerCase()}-d-`)) out.push(`id is not of ${level}`)
  if (!kindsAt(level).includes(d.kind)) out.push(`${level} has no questions of the kind ${d.kind}`)
  for (const id of d.items) {
    const x = items.words.get(id) ?? items.points.get(id)
    if (!x) out.push(`unknown item ${id}`)
    else if (LEVELS.indexOf(x.level) > LEVELS.indexOf(level)) out.push(`${id} is of a later level`)
  }
  const options = [d.right, ...d.wrong]
  const japanese = options.filter(isText)
  if (japanese.length && japanese.length < options.length) out.push('the options are partly Japanese, partly not')
  const seen = options.map((o) => (isText(o) ? plain(o) : o.zhHant))
  if (new Set(seen).size < seen.length) out.push('the options are not all different')
  if (d.wrong.length < 2) out.push('needs at least 2 wrong options')
  options.forEach((o, i) => (isText(o) ? ja(i ? `wrong ${i}` : 'right', o) : loc(i ? `wrong ${i}` : 'right', o)))
  if (d.ja) ja('ja', d.ja)
  d.parts?.forEach((p, i) => ja(`part ${i + 1}`, p))
  if (d.ask) loc('ask', d.ask)
  if (d.mean) loc('mean', d.mean)
  loc('why', d.why, WHY_MAX)
  out.push(...readingSaidProblems(d.why))
  const blanks = (d.ja ?? '').split(BLANK).length - 1
  switch (d.kind) {
    case 'mistake':
      need('parts', 'bad', 'mean')
      never('ja', 'ask', 'mode', 'read')
      if (d.parts && d.bad !== undefined) {
        if (d.bad >= d.parts.length) out.push('"bad" is not one of the parts')
        else if (options.some((o) => isText(o) && plain(o) === plain(d.parts![d.bad!]))) out.push('an option is the mistake itself')
      }
      break
    case 'partner':
    case 'similar':
      need('ja', 'mean')
      never('parts', 'bad', 'mode', 'read')
      if (d.kind === 'similar') need('ask')
      if (blanks !== 1) out.push('"ja" needs one （　）')
      break
    case 'usage':
      need('ja', 'mean')
      never('parts', 'bad', 'mode', 'read', 'ask')
      out.push(...usageShapeProblems(options.filter(isText)[0] ?? '', options.filter(isText).slice(1)))
      break
    case 'sameKanji': {
      need('ja', 'read', 'mean')
      never('parts', 'bad', 'mode', 'ask')
      if (d.ja && d.read) {
        if (!hasKanji(d.read)) out.push('"read" has no kanji')
        if (plain(d.ja).split(d.read).length !== 2) out.push(`「${d.read}」 must stand once in "ja"`)
        else {
          // The reading of that part, from the furigana: everything but the part, taken away from both ends.
          const at = plain(d.ja).indexOf(d.read)
          const [before, after] = [replaceRange(d.ja, at, plain(d.ja).length, ''), replaceRange(d.ja, 0, at + d.read.length, '')]
          const whole = readingOf(d.ja)
          const mine = whole.slice(readingOf(before).length, whole.length - readingOf(after).length)
          if (mine !== d.right) out.push(`the furigana of 「${d.read}」 says ${mine}, the answer ${String(d.right)}`)
        }
      }
      if (options.some((o) => !isText(o) || !/^[ぁ-ゖー]+$/.test(o))) out.push('the options must be hiragana')
      break
    }
    case 'life':
      need('mode', 'ask', 'mean')
      never('parts', 'bad', 'read')
      if (d.mode !== 'say') need('ja')
      if (d.mode === 'say' && japanese.length === 0) out.push('what is said is Japanese')
      if (blanks > 1 || (blanks && d.mode === 'hear')) out.push('"ja" has too many （　）')
  }
  // A reader of Chinese must not find the answer by its kanji. (What is heard is not seen.)
  if (d.free === undefined && d.kind !== 'sameKanji' && d.kind !== 'mistake' && d.kind !== 'usage') {
    const prompt = `${d.mode === 'hear' ? '' : (d.ja ?? '')} ${d.ask?.zhHant ?? ''} ${d.kind === 'partner' ? (d.mean?.zhHant ?? '') : ''}`
    const seen = options.map((o) => (isText(o) ? o : o.zhHant))
    if (japanese.length ? isFreeByKanji(prompt, seen, 0) : isFree(prompt, seen, 0)) out.push('its kanji match the right option alone: change the options, or write "free: no" when they do not give it away')
  }
  return out
}

/** The right sentence of a 用法 question may be this many characters longer than the longest wrong one. */
export const USAGE_LONGER = 4

/**
 * The shape of a 用法 question must not give its answer away: every option is one sentence (what is quoted in 「」 does not
 * count), and the right one is not clearly the longest.
 */
export function usageShapeProblems(right: string, wrong: readonly string[]): string[] {
  const out: string[] = []
  for (const o of [right, ...wrong]) {
    const s = plain(o)
    if (/[。！？!?][^。！？!?]/.test(s.replace(/「[^」]*」/g, ''))) out.push(`an option of a 用法 question is one sentence: 「${s}」`)
  }
  const longer = plain(right).length - Math.max(...wrong.map((w) => plain(w).length))
  if (longer > USAGE_LONGER) out.push(`the right option is clearly the longest (by ${longer} characters, at most ${USAGE_LONGER})`)
  return out
}

/** The first lesson of the level (on both readers' paths) after which everything in a question is taught, by question id; or what is not. */
export const placeDrills = (drills: readonly Drill[], level: Level, readers: readonly (readonly LevelData[])[], detector: FormDetector, grammar: GrammarDetector) =>
  placeTexts(drills.map((d) => ({ id: d.id, items: d.items, texts: drillTexts(d) })), level, readers, detector, grammar)

/** The same for any texts about items. */
export function placeTexts(drills: readonly { id: string; items: readonly string[]; texts: readonly Text[] }[], level: Level, readers: readonly (readonly LevelData[])[], detector: FormDetector, grammar: GrammarDetector): Map<string, { step?: string; problem?: string }> {
  const out = new Map<string, { step?: string; problem?: string }>()
  if (!drills.length) return out
  const texts = new Map(drills.map((d) => [d.id, d.texts] as const))
  const wanted = readers.map((levels) => {
    const index = stepIndex(levels)
    const place: Unplaced = { level, items: drills.map((d) => ({ id: d.id, texts: texts.get(d.id)! })), found: new Map(), missing: new Map() }
    const own = levels.map((x) => ({ ...x, drills: [] }))
    wordAudit(own, detector.tokenizer as FullTokenizer, undefined, place)
    const at = new Map<string, number | string>()
    const items = itemsOf(levels)
    for (const d of drills) {
      const words = place.found.get(d.id)
      if (words === undefined) {
        at.set(d.id, `not taught at ${level}: ${place.missing.get(d.id)?.join('、')}`)
        continue
      }
      let from = words
      let late: string | undefined
      for (const t of texts.get(d.id)!)
        for (const u of [...detector.uses(t.markup), ...grammar.uses(t.markup)]) {
          const f = featureOf(u.feature, grammar)
          const n = taughtFrom(teachingSteps(u.feature, f), level, index)
          if (n === undefined) late = `「${u.at}」 is ${f.en} (${f.level})`
          else from = Math.max(from, n)
        }
      // The lessons of the items themselves.
      for (const id of d.items) {
        const [x, kind] = items.words.has(id) ? [items.words.get(id)!, 'vocab'] : [items.points.get(id)!, 'grammar']
        if (x?.level === level) from = Math.max(from, index.get(`${level}:${kind}:${x.lesson}`) ?? 0)
      }
      at.set(d.id, late ?? from)
    }
    return { at, index }
  })
  const lessons = readers[0].find((d) => d.level === level)!.path.stages.flatMap((s) => s.steps).filter((s) => s.kind === 'vocab' || s.kind === 'grammar').map(pathStepKey)
  for (const d of drills) {
    const froms = wanted.map((w) => w.at.get(d.id)!)
    const problem = froms.find(isText)
    const step = problem ? undefined : lessons.find((s) => wanted.every((w, i) => (w.index.get(`${level}:${s}`) ?? -1) >= (froms[i] as number)))
    out.set(d.id, step ? { step } : { problem: problem ?? 'no lesson comes after everything it uses' })
  }
  return out
}

// ---------- drafts ----------

const split = (s: string) => s.split(' / ').map((x) => x.trim()).filter(Boolean)
const localized = (s: string): Localized | undefined => {
  const at = s.indexOf(' | ')
  return at < 0 ? undefined : { en: s.slice(0, at).trim(), zhHant: s.slice(at + 3).trim() }
}

const glossOf = (s: string) => {
  const [ja, meaning = ''] = s.split(' = ')
  return { ja: ja.trim(), meaning: localized(meaning) ?? { en: '', zhHant: '' } }
}

/**
 * Questions written as text, one block each:
 *
 *   # mistake g-010
 *   mean: It is cheap and tasty. | 又便宜又好吃。
 *   parts: {安|やす}いと / おいしいです。
 *   bad: 1
 *   right: {安|やす}くて
 *   wrong: {安|やす}いで / {安|やす}くと
 *   why: …en… | …繁中…
 *
 * An item is an id (`n5-g-010`, or `g-010` of this level) or a word as it is written in the list (`薬`, `開く(あく)`).
 * With `id: n5-d-0093` the block takes the place of that question (drills.ts add), so that saved mistakes stay with it.
 * `gloss: {混雑時|こんざつじ} = when it is crowded | 人多的時候 / …` explains words of a daily-life question that are not taught yet.
 * `shorter: yes` says that the correction leaves words out on purpose (`lostWords`).
 */
export function parseDraft(text: string, level: Level, items: Items): { drill: Drill; line: number; problems: string[]; shorter: boolean }[] {
  const byWord = new Map<string, VocabItem[]>()
  for (const v of items.words.values()) for (const w of new Set([v.word, ...(v.alt ?? [])])) byWord.set(w, [...(byWord.get(w) ?? []), v])
  const find = (ref: string): string | undefined => {
    const id = /^[gv]-\d/.test(ref) ? `${level.toLowerCase()}-${ref}` : ref
    if (items.words.has(id) || items.points.has(id)) return id
    const [, word, reading] = /^([^(（]+)(?:[(（]([^)）]+)[)）])?$/.exec(ref) ?? []
    const all = (byWord.get(word) ?? []).filter((v) => !reading || v.reading === reading).filter((v) => LEVELS.indexOf(v.level) <= LEVELS.indexOf(level))
    // The word of this level first, then the nearest easier one.
    const best = [...all].sort((a, b) => LEVELS.indexOf(b.level) - LEVELS.indexOf(a.level))
    return best.length > 1 && best[0].level === best[1].level && !reading ? undefined : best[0]?.id
  }
  const out: { drill: Drill; line: number; problems: string[]; shorter: boolean }[] = []
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].startsWith('# ')) continue
    const line = i + 1
    const [kind, ...refs] = lines[i].slice(2).trim().split(/\s+/)
    const f: Record<string, string> = {}
    while (i + 1 < lines.length && !lines[i + 1].startsWith('# ')) {
      const m = /^(\w+):\s*(.*)$/.exec(lines[++i])
      if (m) f[m[1]] = m[2].trim()
    }
    const problems: string[] = []
    const ids = refs.flatMap((r) => {
      const id = find(r)
      if (!id) problems.push(`no such word or point: ${r} (write its reading too when there are two: 開く(あく))`)
      return id ?? []
    })
    const loc = (k: string) => {
      if (f[k] === undefined) return undefined
      const l = localized(f[k])
      if (!l) problems.push(`"${k}" needs English and Chinese: en | zh`)
      return l
    }
    const option = (s: string) => localized(s) ?? s
    // `note:` is for the one who mends it: what the judges said.
    for (const k of Object.keys(f)) if (!['note', 'mean', 'parts', 'bad', 'right', 'wrong', 'why', 'ja', 'ask', 'read', 'mode', 'free', 'id', 'shorter', 'gloss'].includes(k)) problems.push(`unknown line "${k}:"`)
    const drill = {
      id: f.id ?? '',
      kind,
      step: 'vocab:1',
      items: ids,
      ...(f.ask && { ask: loc('ask') }),
      ...(f.mode && { mode: f.mode }),
      ...(f.ja && { ja: f.ja }),
      ...(f.read && { read: f.read }),
      ...(f.parts && { parts: split(f.parts), bad: Number(f.bad) - 1 }),
      right: option(f.right ?? ''),
      wrong: split(f.wrong ?? '').map(option),
      ...(f.mean && { mean: loc('mean') }),
      ...(f.gloss && { gloss: split(f.gloss).map(glossOf) }),
      why: loc('why') ?? { en: '', zhHant: '' },
      ...(f.free === 'no' && { free: false }),
    } as Drill
    out.push({ drill, line, problems, shorter: f.shorter === 'yes' })
  }
  return out
}

/** A question as the text it was written in (parseDraft reads it again), with a note. */
export function draftText(d: Drill, items: Items, note?: string): string {
  const show = (x: string | Localized) => (isText(x) ? x : `${x.en} | ${x.zhHant}`)
  const ref = (id: string) => {
    const v = items.words.get(id)
    return v ? (v.word === v.reading ? v.word : `${v.word}(${v.reading})`) : id
  }
  const line = (k: string, x: string | Localized | undefined) => (x === undefined ? [] : [`${k}: ${show(x)}`])
  return [
    `# ${d.kind} ${d.items.map(ref).join(' ')}`,
    ...line('note', note),
    ...line('mode', d.mode),
    ...line('ask', d.ask),
    ...line('ja', d.ja),
    ...line('read', d.read),
    ...(d.kind === 'mistake' ? line('mean', d.mean) : []),
    ...line('parts', d.parts?.join(' / ')),
    ...line('bad', d.bad === undefined ? undefined : String(d.bad + 1)),
    ...line('right', d.right),
    `wrong: ${d.wrong.map(show).join(' / ')}`,
    ...(d.kind === 'mistake' ? [] : line('mean', d.mean)),
    ...line('gloss', d.gloss?.map((g) => `${g.ja} = ${g.meaning.en} | ${g.meaning.zhHant}`).join(' / ')),
    ...line('why', d.why),
    ...line('free', d.free === false ? 'no' : undefined),
  ].join('\n')
}

/** One question a line, so that a change shows as one line. */
export const drillsText = (drills: readonly Drill[]) => (drills.length ? `[\n${drills.map((d) => JSON.stringify(d)).join(',\n')}\n]\n` : '[]\n')
