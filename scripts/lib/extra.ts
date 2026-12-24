/**
 * More sentences and short dialogues for the lessons (content/extra/<level>.json): how a draft is read, what they have to
 * obey, and from which lesson on they may be asked. scripts/extra.ts is the command.
 */
import { DialogueSchema, ExtraSentenceSchema, LEVELS, type Dialogue, type ExtraFile, type ExtraSentence, type Level, type Localized, type VocabItem } from '../../src/data/schema.ts'
import { readingOf, stripFurigana } from '../../src/lib/furigana.ts'
import { jaProblems, proseProblems, zodProblems } from './checks.ts'
import { WHY_MAX, type Items } from './drills.ts'
import { isFree, isFreeByKanji } from './free.ts'
import type { FullTokenizer, Text, Token } from './taught.ts'

export const BLANK = '（　）'
const plain = stripFurigana
export const SENTENCE_MAX = 32
/** A line of a dialogue. */
export const LINE_MAX = 34

/** The whole sentence. */
export const extraSentence = (s: Pick<ExtraSentence, 'ja' | 'right'>) => s.ja.replace(BLANK, s.right)

export const extraTexts = (s: ExtraSentence): Text[] => [s.right, ...s.wrong].map((o) => ({ where: `sentence ${s.id}`, markup: s.ja.replace(BLANK, o), tested: true }))
export const dialogueTexts = (d: Dialogue): Text[] => d.lines.map((l) => ({ where: `dialogue ${d.id}`, markup: l.ja, tested: true }))
/** The items whose lesson a dialogue has to wait for: any of its own lesson. */

// ---------- what makes two sentences the same ----------

/** The words that make the situation: not the word itself, no names, numbers, places or endings. */
function sceneWords(sentence: string, own: string, tokenizer: FullTokenizer): Set<string> {
  const out = new Set<string>()
  for (const t of tokenizer.tokenize(sentence) as (Token & { basic_form: string })[]) {
    if (!/^(名詞|動詞|形容詞|副詞)$/.test(t.pos)) continue
    if (/^(数|接尾|非自立|固有名詞|代名詞|特殊)$/.test(t.pos_detail_1)) continue
    const w = t.basic_form === '*' ? t.surface_form : t.basic_form
    if (own.includes(w) || w.includes(own) || ['する', 'ある', 'いる', 'なる', 'です', '私', '人', '今日', '昨日', '明日', '毎日', '今'].includes(w)) continue
    out.add(w)
  }
  return out
}

/** Is `b` only `a` with another name, number, place or day? */
export function sameScene(a: string, b: string, own: string, tokenizer: FullTokenizer): boolean {
  const [x, y] = [sceneWords(a, own, tokenizer), sceneWords(b, own, tokenizer)]
  if (!x.size || !y.size) return false
  const both = [...x].filter((w) => y.has(w)).length
  return both / Math.min(x.size, y.size) > 0.6 && both / Math.max(x.size, y.size) >= 0.5
}

// ---------- problems ----------

const loc = (label: string, l: Localized, max?: { en: number; zhHant: number }): string[] => [
  ...proseProblems(label, l, false),
  // (A 『 』 inside 「 」 is the nested form.)
  ...(/『[^』]*[ぁ-ヿ][^』]*』/.test(l.zhHant.replace(/「[^」]*」/g, '')) ? [`${label}: Japanese inside Chinese stands in 「 」, not 『 』`] : []),
  ...(max && plain(l.en).length > max.en ? [`${label}: the English is too long (${plain(l.en).length}, at most ${max.en})`] : []),
  ...(max && plain(l.zhHant).length > max.zhHant ? [`${label}: the Chinese is too long (${plain(l.zhHant).length}, at most ${max.zhHant})`] : []),
]

/** Does this part of a sentence hold the word, in some form? */
function holdsWord(v: VocabItem, right: string, tokenizer: FullTokenizer): boolean {
  const bare = (w: string) => w.replace(/[〜~]/g, '').replace(/(?<=.)(する|な)$/, '')
  const forms = [v.word, v.reading, ...(v.alt ?? [])].map(bare).filter(Boolean)
  const text = plain(right)
  if (forms.some((w) => text.includes(w) || readingOf(right).includes(w))) return true
  const stem = forms.map((w) => w.replace(/[うくぐすつぬぶむるい]$/, '')).filter((w) => w.length > 0)
  return tokenizer.tokenize(text).some((t) => forms.includes(t.basic_form)) || stem.some((w) => w.length > 1 ? text.startsWith(w) || readingOf(right).startsWith(w) : /[一-鿿]/.test(w) && text.startsWith(w))
}

export function sentenceProblems(s: ExtraSentence, items: Items, tokenizer: FullTokenizer): string[] {
  const parsed = ExtraSentenceSchema.safeParse(s)
  if (!parsed.success) return zodProblems(parsed.error)
  const out: string[] = []
  const level = s.id.slice(0, 2).toUpperCase() as Level
  const v = items.words.get(s.item)
  const p = items.points.get(s.item)
  if (!v && !p) return [`unknown item ${s.item}`]
  if ((v ?? p)!.level !== level) out.push(`${s.item} is not of ${level}`)
  out.push(...jaProblems('ja', s.ja), ...[s.right, ...s.wrong].flatMap((o, i) => jaProblems(i ? `wrong ${i}` : 'the word', o)), ...loc('mean', { en: s.en, zhHant: s.zhHant }))
  if (s.ja.split(BLANK).length !== 2) out.push('"ja" needs the word once in 《 》')
  const whole = plain(extraSentence(s))
  if ([...whole].length > SENTENCE_MAX) out.push(`the sentence is too long (${[...whole].length} characters, at most ${SENTENCE_MAX})`)
  if (!/[。？！]」?$/.test(whole)) out.push('the sentence has no 。 at its end')
  if (/[。？！]」。/.test(whole)) out.push('no 。 after 。」')
  const options = [s.right, ...s.wrong].map(plain)
  if (new Set(options).size < options.length) out.push('the options are not all different')
  if (v) {
    if (!holdsWord(v, s.right, tokenizer)) out.push(`「${plain(s.right)}」 is not a form of ${v.word}`)
    // Its own reading: 明日 is あした here when the lesson says so.
    if (plain(s.right) === v.word && ![v.reading, ...(v.readings ?? [])].includes(readingOf(s.right))) out.push(`${v.word} is read ${v.reading} in its lesson, not ${readingOf(s.right)}`)
    if (plain(s.ja.replace(BLANK, '')).includes(v.word) && v.word.length > 1) out.push('the sentence shows the word a second time')
    if (sameScene(v.example.ja, whole, v.word, tokenizer)) out.push(`almost the sentence the lesson has already: ${v.example.ja}`)
  }
  if (isFreeByKanji(s.ja.replace(BLANK, ''), [s.right, ...s.wrong], 0)) out.push('its kanji match the right word alone: change an option or the sentence')
  return out
}

export function dialogueProblems(d: Dialogue): string[] {
  const parsed = DialogueSchema.safeParse(d)
  if (!parsed.success) return zodProblems(parsed.error)
  const out: string[] = [...loc('scene', d.scene, { en: 90, zhHant: 40 })]
  d.lines.forEach((l, i) => {
    out.push(...jaProblems(`line ${i + 1}`, l.ja), ...loc(`line ${i + 1}`, { en: l.en, zhHant: l.zhHant }))
    if ([...plain(l.ja)].length > LINE_MAX) out.push(`line ${i + 1} is too long (${[...plain(l.ja)].length} characters, at most ${LINE_MAX})`)
  })
  d.questions.forEach((q, i) => {
    const at = `question ${i + 1}`
    out.push(...loc(`${at} ask`, q.ask, { en: 100, zhHant: 40 }), ...loc(`${at} right`, q.right), ...q.wrong.flatMap((w, k) => loc(`${at} wrong ${k + 1}`, w)), ...loc(`${at} why`, q.why, WHY_MAX))
    const opts = [q.right, ...q.wrong]
    for (const lang of ['en', 'zhHant'] as const) {
      if (new Set(opts.map((o) => o[lang])).size < opts.length) out.push(`${at}: the options are not all different`)
      if (opts.some((o) => /[ぁ-んァ-ン]/.test(o[lang]))) out.push(`${at}: the options are in the learner's language, without Japanese`)
      const n = opts.map((o) => [...o[lang]].length)
      if (n[0] > Math.max(...n.slice(1)) + (lang === 'en' ? 14 : 5)) out.push(`${at}: the right option is clearly the longest`)
    }
    if (isFree(d.lines.map((l) => l.ja).join(' '), opts.map((o) => o.zhHant), 0)) out.push(`${at}: the characters of the right option alone stand in the dialogue: a reader of Chinese needs no Japanese for it`)
  })
  return out
}

// ---------- drafts ----------

const localized = (s: string): Localized | undefined => {
  const at = s.indexOf(' | ')
  return at < 0 ? undefined : { en: s.slice(0, at).trim(), zhHant: s.slice(at + 3).trim() }
}
const NONE: Localized = { en: '', zhHant: '' }

export interface Read<T> {
  value: T
  line: number
  problems: string[]
}

/** A word as it is written in the list (`薬`, `開く(あく)`), or an id. */
export function findItem(ref: string, level: Level, items: Items): string | undefined {
  const id = /^[gv]-\d/.test(ref) ? `${level.toLowerCase()}-${ref}` : ref
  if (items.words.has(id) || items.points.has(id)) return id
  const [, word, reading] = /^([^(（]+)(?:[(（]([^)）]+)[)）])?$/.exec(ref) ?? []
  const all = [...items.words.values()].filter((v) => v.level === level && (v.word === word || v.alt?.includes(word)) && (!reading || v.reading === reading))
  return all.length === 1 ? all[0].id : undefined
}

/**
 * Sentences, one block each:
 *
 *   # 薬(くすり)
 *   ja: {朝|あさ}ごはんのあと、《{薬|くすり}》を{飲|の}みます。
 *   mean: I take medicine after breakfast. | 早餐後我吃藥。
 *   wrong: {切手|きって} / {雑誌|ざっし} / {時計|とけい} / {傘|かさ}
 */
export function parseSentences(text: string, level: Level, items: Items): Read<ExtraSentence>[] {
  const out: Read<ExtraSentence>[] = []
  const all = text.split(/\r?\n/)
  for (let i = 0; i < all.length; i++) {
    if (!all[i].startsWith('# ')) continue
    const line = i + 1
    const ref = all[i].slice(2).trim()
    const f: Record<string, string> = {}
    while (i + 1 < all.length && !/^##? /.test(all[i + 1])) {
      const m = /^(\w+):\s*(.*)$/.exec(all[++i])
      if (m) f[m[1]] = m[2].trim()
    }
    const problems: string[] = []
    const item = findItem(ref, level, items)
    if (!item) problems.push(`no such word or point: ${ref} (as it is written in the list, with its reading)`)
    for (const k of Object.keys(f)) if (!['ja', 'mean', 'wrong', 'typed', 'id', 'note'].includes(k)) problems.push(`unknown line "${k}:"`)
    const m = /《([^《》]+)》/.exec(f.ja ?? '')
    if (!m) problems.push('"ja" needs the word in 《 》')
    const mean = localized(f.mean ?? '')
    if (!mean) problems.push('"mean" needs English and Chinese: en | zh')
    const value: ExtraSentence = {
      id: f.id ?? '',
      item: item ?? 'n5-v-0000',
      step: 'vocab:1',
      ja: (f.ja ?? '').replace(/《[^《》]+》/, BLANK),
      right: m?.[1] ?? '',
      wrong: (f.wrong ?? '').split(' / ').map((x) => x.trim()).filter(Boolean),
      ...(mean ?? NONE),
      ...(f.typed === 'no' && { typed: false }),
    }
    out.push({ value, line, problems })
  }
  return out
}

/**
 * Dialogues, one block each:
 *
 *   ## vocab:3
 *   scene: Two students talk before class. | 兩個學生在上課前聊天。
 *   - {田中|たなか}：おはようございます。 = Tanaka: Good morning. | 田中：早安。
 *   ask: … | …
 *   right: … | …
 *   wrong: … | … / … | … / … | …
 *   why: … | …
 */
export function parseDialogues(text: string): Read<Dialogue>[] {
  const out: Read<Dialogue>[] = []
  for (const [n, raw] of text.split(/\r?\n/).entries()) {
    const s = raw.trim()
    const cur = out.at(-1)
    if (s.startsWith('## ')) {
      out.push({ value: { id: '', lesson: s.slice(3).trim(), step: s.slice(3).trim(), scene: NONE, lines: [], questions: [] }, line: n + 1, problems: [] })
      continue
    }
    if (!cur || !s) continue
    const d = cur.value
    const two = (x: string, what: string) => localized(x) ?? (cur.problems.push(`${what} needs English and Chinese: en | zh`), NONE)
    const m = /^(\w+):\s*(.*)$/.exec(s)
    if (s.startsWith('- ')) {
      const at = s.indexOf(' = ')
      if (at < 0) cur.problems.push(`a line needs its meaning after " = ": ${s}`)
      else d.lines.push({ ja: s.slice(2, at).trim(), ...two(s.slice(at + 3), 'a line') })
    } else if (m?.[1] === 'id') d.id = m[2]
    else if (m?.[1] === 'note') continue
    else if (m?.[1] === 'scene') d.scene = two(m[2], 'scene')
    else if (m?.[1] === 'ask') d.questions.push({ ask: two(m[2], 'ask'), right: NONE, wrong: [], why: NONE })
    else if (m && d.questions.length && m[1] === 'right') d.questions.at(-1)!.right = two(m[2], 'right')
    else if (m && d.questions.length && m[1] === 'wrong') d.questions.at(-1)!.wrong = m[2].split(' / ').map((x) => two(x, 'a wrong option'))
    else if (m && d.questions.length && m[1] === 'why') d.questions.at(-1)!.why = two(m[2], 'why')
    else cur.problems.push(`what is this line? ${s}`)
  }
  return out
}

const refOf = (id: string, items: Items) => {
  const v = items.words.get(id)
  return v ? (v.word === v.reading ? v.word : `${v.word}(${v.reading})`) : id
}
/** As written in a draft, with a note, to be mended. */
export const sentenceText = (s: ExtraSentence, items: Items, note?: string) =>
  [`# ${refOf(s.item, items)}`, ...(note ? [`note: ${note}`] : []), `ja: ${s.ja.replace(BLANK, `《${s.right}》`)}`, `mean: ${s.en} | ${s.zhHant}`, `wrong: ${s.wrong.join(' / ')}`].join('\n')
export const dialogueText = (d: Dialogue, note?: string) => {
  const two = (l: Localized) => `${l.en} | ${l.zhHant}`
  return [
    `## ${d.lesson}`,
    ...(note ? [`note: ${note}`] : []),
    `scene: ${two(d.scene)}`,
    ...d.lines.map((l) => `- ${l.ja} = ${two(l)}`),
    ...d.questions.flatMap((q) => [`ask: ${two(q.ask)}`, `right: ${two(q.right)}`, `wrong: ${q.wrong.map(two).join(' / ')}`, `why: ${two(q.why)}`]),
  ].join('\n')
}

/** One a line, so that a change shows as one line. */
export const extraText = (f: ExtraFile): string => {
  const list = (xs: readonly unknown[]) => (xs.length ? `[\n${xs.map((x) => JSON.stringify(x)).join(',\n')}\n]` : '[]')
  return `{"sentences":${list(f.sentences)},\n"dialogues":${list(f.dialogues)}}\n`
}
export const rankOf = (l: Level) => LEVELS.indexOf(l)
