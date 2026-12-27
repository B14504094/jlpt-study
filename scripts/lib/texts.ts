/**
 * Reading texts, cloze texts and recordings written as plain text (scripts/texts.ts): one block each, an empty line between.
 *
 *   =short The new lift | 新電梯                       (short, medium, long, info, integrated, thematic)
 *   p Japanese | English | Chinese                    a paragraph (`p2` of the second text)
 *   n / l / h / r                                     of a notice: its title, a line, the head of the table, a row (cells: a / b / c)
 *   g word = English | Chinese                        the word list
 *   q question                                        then its options and the reason:
 *   o + right / wrong / wrong / wrong
 *   ! why, in English | in Chinese
 *
 *   =cloze title | 標題                                p with （１）（２）… and for each blank `o` and `!`
 *
 *   =task title | 標題                                 (task, point, summary, utterance, quick, integrated)
 *   who F=Mother|媽媽 M=Boy|男孩                       names for the translation (woman and man without it)
 *   s / q  Japanese | English | Chinese               the situation; the question
 *   F / M / F2 / M2  Japanese | English | Chinese     a line of the talk
 *   o + right / wrong / …                             printed options, or for spoken ones one line each:
 *   + Japanese | English | Chinese   and   - Japanese | English | Chinese
 *   keep                                              the options stay in this order (numbers, days)
 *   g word = English | Chinese                        a note above the options (N3 to N1)
 *   ! why
 *
 * Furigana, the numbers of spoken options and their order (right answers spread evenly) are added here. The page shuffles
 * the options of reading, not those of recordings: at N3 to N1 each place is right equally often over all recordings of
 * an exam and over the extra practice, the ones that keep their order counted in. (N5 and N4 went live with an even spread within each kind only.)
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { SPOKEN_OPTIONS, type Level, type ListeningFormat, type Localized, type MockTexts, type MoreTexts, type ReadingPassage, type Speaker, type TextSet } from '../../src/data/schema.ts'
import { stripFurigana } from '../../src/lib/furigana.ts'
import { clozeMark } from '../../src/lib/reading.ts'
import { furi, furiEn, furiZh } from './furi.ts'
import { CONTENT, existsSync } from './paths.ts'
import type { Tokenizer } from './particles.ts'
import type { Text } from './taught.ts'

export const LISTEN = ['task', 'point', 'summary', 'utterance', 'quick', 'integrated-listening']
/** `rd`, `cz`, `ls` for practice, `xr`, `xc`, `xl` for the exams. */
export type Codes = [reading: string, cloze: string, listening: string]

const three = (s: string, where: string): [string, string, string] => {
  const x = s.split(' | ').map((y) => y.trim())
  if (x.length !== 3 || x.some((y) => !y)) throw new Error(`${where}: 「${s}」 is not Japanese | English | Chinese`)
  return x as [string, string, string]
}
const two = (s: string, where: string): Localized => {
  const x = s.split(' | ').map((y) => y.trim())
  if (x.length !== 2 || x.some((y) => !y)) throw new Error(`${where}: 「${s}」 is not English | Chinese`)
  return { en: x[0], zhHant: x[1] }
}

const codeOf = (kind: string, codes: Codes) => (kind === 'cloze' ? codes[1] : LISTEN.includes(kind) ? codes[2] : codes[0])
/** Of the texts that stay out of practice (the mock exams), and of the extra practice. */
export const MOCK_CODES: Codes = ['xr', 'xc', 'xl']
export const MORE_CODES: Codes = ['rd', 'cz', 'ls']
/** Extra practice is numbered from 101, so that its place is known by its id. */
const base = (code: string) => (code.startsWith('x') ? 0 : 100)

/** Gives every new block its number. The number of a dropped one stays in the file (`// dropped xl 012`) and is not used again. */
export function numbered(drafts: readonly string[], codes: Codes): string[] {
  const last: Record<string, number> = Object.fromEntries(codes.map((c) => [c, base(c)]))
  const see = (code: string, n: string) => (last[code] = Math.max(last[code], Number(n)))
  for (const d of drafts) {
    for (const m of d.matchAll(/^=([\w-]+) #(\d{3}) /gm)) see(codeOf(m[1], codes), m[2])
    for (const m of d.matchAll(/^\/\/ dropped (\w\w) (\d{3})/gm)) see(m[1], m[2])
  }
  return drafts.map((d) => d.replace(/^=([\w-]+) (?!#\d{3} )/gm, (_, kind: string) => `=${kind} #${String(++last[codeOf(kind, codes)]).padStart(3, '0')} `))
}

/** How often each place was right so far, for each number of options and within each kind (recordings at N3 to N1). */
type Used = Record<string, number[]>
export function parseTexts(draft: string, level: string, codes: Codes, tok: Tokenizer, used: Used = {}): TextSet {
  const set: TextSet = { passages: [], cloze: [], items: [] }
  const F = (s: string) => furi(s, tok)
  const why = (s: string, w: string): Localized => {
    const x = two(s, w)
    return { en: furiEn(x.en, tok), zhHant: furiZh(x.zhHant, tok) }
  }
  const blocks = draft.replace(/\r/g, '').split(/\n(?==)/).map((b) => b.trim()).filter((b) => b.startsWith('='))
  // Right answers: a, b, c, d in turn, within each kind, starting anywhere.
  const turn: Record<string, number> = {}
  const pattern = (options: number) => (options === 3 ? [1, 2, 0, 2, 0, 1] : [2, 0, 3, 1, 0, 2, 1, 3])
  const even = /^N[1-3]$/.test(level)
  const uses = (key: string, options: number) => (used[key] ??= Array<number>(options).fill(0))
  const evenPlace = (kind: string, options: number): number => {
    const all = uses(`${options}`, options)
    const own = uses(kind, options)
    const at = all.reduce((a, b) => a + b, 0) % pattern(options).length
    const next = [...pattern(options).slice(at), ...pattern(options)]
    const free = next.filter((p) => all[p] === Math.min(...all))
    return free.find((p) => own[p] === Math.min(...free.map((x) => own[x])))!
  }
  const take = (kind: string, options: number, place: number) => {
    uses(`${options}`, options)[place]++
    uses(kind, options)[place]++
  }
  if (even)
    for (const b of blocks.filter((x) => /^keep\s*$/m.test(x))) {
      const kind = b.slice(1, b.indexOf(' '))
      if (!LISTEN.includes(kind)) continue
      const printed = /^o (.+)$/m.exec(b)?.[1].split(' / ').map((o) => o.trim()[0])
      const marks = printed ?? b.split('\n').flatMap((l) => (/^[+-] /.test(l) ? [l[0]] : []))
      take(kind, marks.length, marks.indexOf('+'))
    }
  for (const b of blocks) {
    const [head, ...rest] = b.split('\n').map((l) => l.trimEnd()).filter((l) => l && !l.startsWith('//'))
    const m = /^=([\w-]+) #(\d{3}) (.*)$/.exec(head)
    if (!m) throw new Error(`「${head}」 has no number (npx tsx scripts/texts.ts number ${level.toLowerCase()})`)
    const kind = m[1]
    const id = `${level.toLowerCase()}-${codeOf(kind, codes)}-${m[2]}`
    const title = two(m[3], id)
    const lines = rest.map((l) => {
      const at = l.indexOf(' ')
      return at < 0 ? [l, ''] : [l.slice(0, at), l.slice(at + 1).trim()]
    })
    /** Options `+ right / wrong …`, in an order that spreads the right answers. */
    const order = <T,>(options: { x: T; right: boolean }[], keep: boolean): { options: T[]; answer: number } => {
      const right = options.findIndex((o) => o.right)
      if (options.filter((o) => o.right).length !== 1) throw new Error(`${id}: ${options.filter((o) => o.right).length} right answers`)
      if (keep) return { options: options.map((o) => o.x), answer: right }
      const places = pattern(options.length)
      const spread = even && LISTEN.includes(kind)
      const answer = spread ? evenPlace(kind, options.length) : places[(turn[kind] = (turn[kind] ?? -1) + 1) % places.length]
      if (spread) take(kind, options.length, answer)
      const wrong = options.filter((o) => !o.right)
      wrong.splice(answer, 0, options[right])
      return { options: wrong.map((o) => o.x), answer }
    }
    const optionLine = (s: string) => s.split(' / ').map((o) => ({ x: o.replace(/^\+ /, '').trim(), right: o.startsWith('+ ') }))
    const all = (k: string) => lines.filter((l) => l[0] === k).map((l) => l[1])

    if (kind === 'cloze' || !LISTEN.includes(kind)) {
      const en: string[] = []
      const zh: string[] = []
      const text: string[] = []
      const textB: string[] = []
      const notice: { title: string; lines: string[]; table?: { head: string[]; rows: string[][] } } = { title: '', lines: [] }
      const glossary: ReadingPassage['glossary'] = []
      const questions: ReadingPassage['questions'] = []
      let q = ''
      let opts: { options: string[]; answer: number } | undefined
      const cells = (s: string) => {
        const x = three(s, id)
        en.push(x[1].split(' / ').join(' | '))
        zh.push(x[2].split(' / ').join('｜'))
        return x[0].split(' / ').map((c) => F(c.trim()))
      }
      for (const [k, v] of lines) {
        if (k === 'p' || k === 'p2' || k === 'n' || k === 'l') {
          const x = three(v, id)
          en.push(x[1])
          zh.push(x[2])
          if (k === 'p') text.push(F(x[0]))
          else if (k === 'p2') textB.push(F(x[0]))
          else if (k === 'n') notice.title = F(x[0])
          else notice.lines.push(F(x[0]))
        } else if (k === 'h') {
          if (notice.table) throw new Error(`${id}: a notice has one table, the second one would take its place`)
          notice.table = { head: cells(v), rows: [] }
        } else if (k === 'r') notice.table!.rows.push(cells(v))
        else if (k === 'g') {
          const at = v.indexOf(' = ')
          glossary.push({ ja: F(v.slice(0, at)), meaning: two(v.slice(at + 3), id) })
        } else if (k === 'q') q = F(v)
        // (The page shuffles them: the order here is only for whoever reads the file.)
        else if (k === 'o') opts = order(optionLine(v).map((o) => ({ ...o, x: F(o.x) })), lines.some((l) => l[0] === 'keep'))
        else if (k === '!') {
          questions.push({ q, options: opts!.options, answer: opts!.answer, explain: why(v, id) })
          opts = undefined
        } else if (k !== 'keep') throw new Error(`${id}: 「${k} ${v}」?`)
      }
      const translation = { en: en.join('\n'), zhHant: zh.join('\n') }
      if (kind === 'cloze') set.cloze.push({ id, title, text, translation, blanks: questions.map(({ options, answer, explain }) => ({ options, answer, explain })) })
      else set.passages.push({ id, format: kind as ReadingPassage['format'], title, text, ...(textB.length && { textB }), ...(notice.title && { notice }), translation, glossary, questions })
      continue
    }

    const format = kind.replace('-listening', '') as ListeningFormat
    const names: Record<string, [string, string]> = { F: ['Woman', '女'], M: ['Man', '男'], F2: ['Woman 2', '女2'], M2: ['Man 2', '男2'] }
    for (const w of all('who')) for (const x of w.matchAll(/(F2|M2|F|M)=([^|]+)\|(\S+)/g)) names[x[1]] = [x[2], x[3]]
    const en: string[] = []
    const zh: string[] = []
    const line = (s: string, who?: string) => {
      const x = three(s, id)
      en.push(who ? `${names[who][0]}: ${x[1]}` : x[1])
      zh.push(who ? `${names[who][1]}：${x[2]}` : x[2])
      return F(x[0])
    }
    const [s] = all('s')
    const [question] = all('q')
    const setup = s && line(s)
    const asked = question && line(question)
    const script = lines.filter((l) => /^[FM]2?$/.test(l[0])).map(([k, v]) => ({ speaker: k as Speaker, ja: line(v, k) }))
    const keep = lines.some((l) => l[0] === 'keep')
    let options: string[]
    let answer: number
    if (SPOKEN_OPTIONS.includes(format)) {
      const o = order(lines.filter((l) => l[0] === '+' || l[0] === '-').map(([k, v]) => ({ x: three(v, id), right: k === '+' })), keep)
      options = o.options.map((x) => F(x[0]))
      answer = o.answer
      o.options.forEach((x, i) => {
        en.push(`${i + 1}. ${x[1]}`)
        zh.push(`${i + 1}. ${x[2]}`)
      })
    } else {
      const o = order(optionLine(all('o')[0] ?? ''), keep)
      options = o.options.map(F)
      answer = o.answer
    }
    const gloss = all('g').map((v) => ({ ja: F(v.slice(0, v.indexOf(' = '))), meaning: two(v.slice(v.indexOf(' = ') + 3), id) }))
    set.items.push({
      id,
      format,
      title,
      ...(setup && { setup }),
      ...(asked && { question: asked }),
      script,
      options,
      answer,
      ...(gloss.length && { gloss }),
      translation: { en: en.join('\n'), zhHant: zh.join('\n') },
      explain: why(all('!')[0] ?? '', id),
    })
  }
  return set
}

const DRAFTS = join(CONTENT, 'texts')
/** The drafts of a level: `n5-mock-1.txt` (one exam each), `n5-more-1.txt` …, in order. */
export const draftFiles = (level: Level, kind: 'mock' | 'more'): string[] =>
  existsSync(DRAFTS)
    ? readdirSync(DRAFTS)
        .filter((f) => new RegExp(`^${level.toLowerCase()}-${kind}-\\d+\\.txt$`).test(f))
        .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
        .map((f) => join(DRAFTS, f))
    : []

export function mockTexts(level: Level, tok: Tokenizer): MockTexts | undefined {
  const sets = draftFiles(level, 'mock').map((f) => parseTexts(readFileSync(f, 'utf8'), level, MOCK_CODES, tok))
  return sets.length ? { level, sets } : undefined
}
export function moreTexts(level: Level, tok: Tokenizer): MoreTexts | undefined {
  const used: Used = {}
  const sets = draftFiles(level, 'more').map((f) => parseTexts(readFileSync(f, 'utf8'), level, MORE_CODES, tok, used))
  return sets.length ? { level, passages: sets.flatMap((s) => s.passages), cloze: sets.flatMap((s) => s.cloze), items: sets.flatMap((s) => s.items) } : undefined
}

/** Everything Japanese in the texts, for the check that all of it is taught at the level or below, or explained. */
export function textsToPlace(set: TextSet): { id: string; items: []; texts: Text[] }[] {
  const one = (id: string, markups: (string | undefined)[], gloss: readonly { ja: string }[] = []) => {
    const phrases = gloss.map((g) => stripFurigana(g.ja))
    return { id, items: [] as [], texts: markups.filter((m): m is string => !!m).map((markup): Text => ({ where: `text ${id}`, markup, tested: true, ...(phrases.length && { phrases }) })) }
  }
  return [
    ...set.passages.map((p) =>
      one(p.id, [...p.text, ...(p.textB ?? []), p.notice?.title, ...(p.notice?.lines ?? []), ...(p.notice?.table ? [...p.notice.table.head, ...p.notice.table.rows.flat()] : []), ...p.questions.flatMap((q) => [q.q, ...q.options])], p.glossary),
    ),
    // A blank is read with its answer in it.
    ...set.cloze.map((c) => one(c.id, [...c.text.map((t) => c.blanks.reduce((s, b, i) => s.replace(clozeMark(i + 1), b.options[b.answer]), t)), ...c.blanks.flatMap((b) => b.options)])),
    ...set.items.map((it) => one(it.id, [it.setup, it.question, ...it.script.map((l) => l.ja), ...it.options], it.gloss)),
  ]
}
