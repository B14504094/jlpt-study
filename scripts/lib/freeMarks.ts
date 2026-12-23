/**
 * Which stored questions are free for a reader of Chinese (the test is in free.ts), and the sweep over the questions
 * and games the app makes. `npm run data:free` stores the marks next to the judged options; `npm run validate` fails
 * when they are out of date or when the app would ask a free question.
 */
import type { CheckedFile } from '../../src/lib/checked.ts'
import { LEVELS, type GrammarPoint, type Kanji, type Level, type VocabItem } from '../../src/data/schema.ts'
import { stripFurigana } from '../../src/lib/furigana.ts'
import { kanjiFillQuestion, kanjiMeaningQuestion } from '../../src/lib/kanjiDrill.ts'
import { vocabMemoryQuestion } from '../../src/lib/kanjiPractice.ts'
import { meaningText } from '../../src/lib/meaning.ts'
import { synonymQuestion } from '../../src/lib/practiceGen.ts'
import { grammarPatternQuestion, matchQuestion, vocabMeaningQuestion } from '../../src/lib/questions.ts'
import { meaningKnown } from '../../src/lib/readerPath.ts'
import { kanjiKindFits, patternFits, vocabKindFits } from '../../src/lib/readerRules.ts'
import { mulberry32 } from '../../src/lib/rng.ts'
import type { Question, Txt } from '../../src/lib/types.ts'
import { freePairs, isFree, traditional, type TaiwanForms } from './free.ts'

export interface LevelData {
  vocab: VocabItem[]
  grammar: GrammarPoint[]
  kanji: Kanji[]
}

export const taiwanForms = (files: ReadonlyMap<Level, LevelData>): TaiwanForms =>
  new Map([...files.values()].flatMap((d) => d.kanji.map((k) => [k.char, { tags: k.tags, tw: k.tw }] as const)))

const zh = (v: VocabItem) => meaningText(v).zhHant
const list = (x: Kanji['meanings']) => x.zhHant.join('、')

/**
 * Free with some three of the wrong options that can be shown: the answer shares characters with the prompt, and at
 * least three options share fewer.
 */
function canBeFree(prompt: string, answer: string, wrong: readonly string[], forms: TaiwanForms): boolean {
  // Alone against one option at a time: the ones that lose to the answer.
  return wrong.filter((w) => isFree(prompt, [answer, w], 0, forms)).length >= 3
}

export interface Marks {
  vocab: Map<string, string>
  grammar: Set<string>
  kanji: Map<string, string>
}

/** The marks the stored questions of a level should have. */
export function freeMarks(level: Level, files: ReadonlyMap<Level, LevelData>, checked: CheckedFile): Marks {
  const forms = taiwanForms(files)
  const words = new Map([...files.values()].flatMap((d) => d.vocab.map((v) => [v.id, v] as const)))
  const points = new Map([...files.values()].flatMap((d) => d.grammar.map((p) => [p.id, p] as const)))
  const kanji = new Map([...files.values()].flatMap((d) => d.kanji.map((k) => [k.id, k] as const)))
  const out: Marks = { vocab: new Map(), grammar: new Set(), kanji: new Map() }
  const data = files.get(level)!
  for (const v of data.vocab) {
    const s = checked.vocab[v.id]
    let marks = ''
    // (A word marked "same" needs no mark, and the meaning of a false friend is asked with its trap.)
    if (s?.m && !v.zh) {
      const w = s.m.map((id) => words.get(id)!)
      if (canBeFree(v.word, zh(v), w.map(zh), forms) || canBeFree(zh(v), v.word, w.map((x) => x.word), forms)) marks += 'm'
    }
    if (s?.sy && canBeFree(v.word, words.get(s.sy.a)!.word, s.sy.w.map((id) => words.get(id)!.word), forms)) marks += 's'
    if (marks) out.vocab.set(v.id, marks)
  }
  for (const p of data.grammar) {
    const s = checked.grammar[p.id]
    if (s?.pattern && canBeFree(p.pattern, p.meaning.zhHant, s.pattern.map((id) => points.get(id)!.meaning.zhHant), forms)) out.grammar.add(p.id)
  }
  for (const k of data.kanji) {
    // (The others mean what they mean in Chinese: only their readings are asked.)
    const s = meaningKnown(k, 'chinese') ? undefined : checked.kanji[k.id]
    let marks = ''
    if (s?.m) {
      const w = s.m.map((id) => kanji.get(id)!)
      if (canBeFree(k.char, list(k.meanings), w.map((x) => list(x.meanings)), forms) || canBeFree(list(k.meanings), k.char, w.map((x) => x.char), forms)) marks += 'm'
    }
    if (s?.fill) {
      const v = words.get(s.fill.v)!
      if (canBeFree(`${v.word.replace(k.char, '〇')} ${zh(v)}`, k.char, s.fill.w, forms)) marks += 'f'
    }
    if (marks) out.kanji.set(k.id, marks)
  }
  return out
}

/** Writes the marks into a checked file; how many questions they are on. */
export function storeMarks(checked: CheckedFile, marks: Marks): number {
  const set = <T extends { free?: unknown }>(items: Record<string, T>, value: (id: string) => T['free'] | undefined) => {
    for (const [id, s] of Object.entries(items)) {
      const free = value(id)
      if (free) s.free = free
      else delete s.free
    }
  }
  set(checked.vocab, (id) => marks.vocab.get(id))
  set(checked.grammar, (id) => (marks.grammar.has(id) ? true : undefined))
  set(checked.kanji, (id) => marks.kanji.get(id))
  return marks.vocab.size + marks.grammar.size + marks.kanji.size
}

/** What a reader of Chinese sees of a text. */
const seen = (t: Txt | undefined): string => (!t ? '' : t.t === 'ja' ? stripFurigana(t.furi) : t.text.zhHant)

/** Is a question of the app free? Choices and games with cards; the others are typed, heard or put in order. */
export function questionIsFree(q: Question, forms: TaiwanForms): boolean {
  if (q.kind === 'mc') return isFree(`${seen(q.prompt)} ${q.hint?.zhHant ?? ''}`, q.options.map(seen), q.answer, forms)
  if (q.kind === 'match' || q.kind === 'memory') return freePairs(q.pairs.map((p) => ({ left: seen(p.left), right: seen(p.right) })), forms).length > 0
  return false
}

/** Makes every meaning, synonym, pattern and matching question the app can ask a reader of Chinese, and lists the free ones. */
export function freeQuestions(files: ReadonlyMap<Level, LevelData>, draws = 3): string[] {
  const forms = taiwanForms(files)
  const words = new Map([...files.values()].flatMap((d) => d.vocab.map((v) => [v.id, v] as const)))
  const out: string[] = []
  const check = (q: Question | undefined, what: string) => {
    if (q && questionIsFree(q, forms)) out.push(`${what} can be answered by matching characters${q.kind === 'mc' ? `: ${traditional(seen(q.prompt))} → ${traditional(seen(q.options[q.answer]))}` : ''}`)
  }
  for (const level of LEVELS) {
    const d = files.get(level)
    if (!d) continue
    for (let n = 0; n < draws; n++) {
      const rng = mulberry32(n * 7919 + 1)
      for (const v of d.vocab) {
        if (v.zh === 'false' && !(v.checked?.ff && vocabMeaningQuestion(v, 'ja2m', rng, 'chinese'))) out.push(`${v.id} ${v.word}: a false friend without its meaning question`)
        if (vocabKindFits('meaning', v, 'chinese')) for (const dir of ['ja2m', 'm2ja'] as const) check(vocabMeaningQuestion(v, dir, rng, 'chinese'), `${v.id} ${v.word}: its meaning`)
        if (vocabKindFits('synonym', v, 'chinese')) check(synonymQuestion(v, rng), `${v.id} ${v.word}: the closest meaning`)
      }
      for (const p of d.grammar) if (patternFits(p, 'chinese')) check(grammarPatternQuestion(p, rng), `${p.id} ${p.pattern}: what it means`)
      for (const k of d.kanji) {
        if (meaningKnown(k, 'chinese')) continue
        if (kanjiKindFits('m', k, 'chinese')) check(kanjiMeaningQuestion(k, rng), `${k.id} ${k.char}: its meaning`)
        if (kanjiKindFits('f', k, 'chinese')) check(kanjiFillQuestion(k, words, rng), `${k.id} ${k.char}: the missing kanji`)
      }
      for (const lesson of new Set(d.vocab.map((v) => v.lesson))) {
        const own = d.vocab.filter((v) => v.lesson === lesson)
        check(matchQuestion(own, rng, 60, 'chinese'), `${level} lesson ${lesson}: the matching game`)
        check(vocabMemoryQuestion(own, rng, 'chinese'), `${level} lesson ${lesson}: the memory game`)
      }
    }
  }
  return [...new Set(out)]
}
