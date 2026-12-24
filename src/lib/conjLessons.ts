/**
 * The conjugation lessons of the study path (N5: the verb groups to the た-form; N4: the potential to the
 * causative-passive). Each lesson has a short explanation and a drill that mixes four kinds of question —
 * type the form, choose the form, spot the wrong conjugation, find the odd one out — on words the path has
 * taught before the lesson. Pure functions: all randomness comes from the `rng` argument.
 */
import { conjReference } from '../data/conjugation.ts'
import { CONJ_LESSONS, type ConjLessonId, type ConjReference, type Level, type Localized, type VocabItem } from '../data/schema.ts'
import { isVerbGroup, looksIchidan, type ConjForm, type Conjugated, type Written } from './conjugate.ts'
import {
  GROUP_KEY,
  conjGroupQuestion,
  conjId, conjKey,
  conjMcQuestion,
  conjTypeQuestion,
  drillAnswer,
  drillPrompt,
  drillable,
  groupAskable,
  groupReason,
  inKana,
  meaningHint,
  qid,
  ruleFor,
  wrongForms,
  type ConjTarget,
} from './conjDrill.ts'
import { freshen, type Memory } from './asked.ts'
import { conjShape } from './conjDrill.ts'
import { wordFurigana } from './furigana.ts'
import { shuffle, type Rng } from './rng.ts'
import { ENDING_JA, POLITE_ENDINGS, ja, type McQuestion, type PoliteEnding, type Question, type TypeQuestion } from './types.ts'
import type { Conjugable } from './wordClass.ts'

export { CONJ_LESSONS, type ConjLessonId }

/** One thing a lesson drills: a form (or the group), for verbs or for adjectives, with a polite ending. */
export interface LessonTarget {
  form: ConjTarget
  adj?: boolean
  ending?: PoliteEnding
}

export const LESSON_LEVEL: Record<ConjLessonId, 'N5' | 'N4'> = {
  groups: 'N5',
  masu: 'N5',
  adj: 'N5',
  te: 'N5',
  nai: 'N5',
  dict: 'N5',
  ta: 'N5',
  potential: 'N4',
  volitional: 'N4',
  ba: 'N4',
  imperative: 'N4',
  passive: 'N4',
  causative: 'N4',
  causativePassive: 'N4',
}

export const LESSON_TARGETS: Record<ConjLessonId, readonly LessonTarget[]> = {
  groups: [{ form: GROUP_KEY }],
  masu: [{ form: 'masu' }, ...POLITE_ENDINGS.map((ending) => ({ form: 'masu' as const, ending }))],
  adj: [
    { form: 'negative', adj: true },
    { form: 'past', adj: true },
    { form: 'pastNegative', adj: true },
  ],
  te: [{ form: 'te' }],
  nai: [{ form: 'nai' }],
  dict: [{ form: 'dict' }],
  ta: [{ form: 'ta' }, { form: 'nakatta' }],
  potential: [{ form: 'potential' }],
  volitional: [{ form: 'volitional' }],
  ba: [{ form: 'ba' }, { form: 'tara' }],
  imperative: [{ form: 'imperative' }, { form: 'prohibitive' }],
  passive: [{ form: 'passive' }],
  causative: [{ form: 'causative' }],
  causativePassive: [{ form: 'causativePassive' }],
}

export const isConjLesson = (x: string): x is ConjLessonId => (CONJ_LESSONS as readonly string[]).includes(x)

/** The lessons of a level, in teaching order. */
export function lessonsAt(level: Level): ConjLessonId[] {
  return CONJ_LESSONS.filter((id) => LESSON_LEVEL[id] === level)
}

/** The forms (and `group`) a lesson drills. */
export function lessonForms(id: ConjLessonId): ConjTarget[] {
  return [...new Set(LESSON_TARGETS[id].map((t) => t.form))]
}

/** The lesson that teaches a form at a level, if any. */
export function lessonOfForm(level: Level, form: ConjTarget): ConjLessonId | undefined {
  return lessonsAt(level).find((id) => LESSON_TARGETS[id].some((t) => t.form === form))
}

/** Forms taught up to and including a lesson (lessons come in this order on every path). */
export function formsTaughtBy(id: ConjLessonId): Set<ConjForm> {
  const upto = CONJ_LESSONS.slice(0, CONJ_LESSONS.indexOf(id) + 1)
  return new Set(upto.flatMap((l) => LESSON_TARGETS[l].map((t) => t.form)).filter((f): f is ConjForm => f !== GROUP_KEY))
}

export function lessonContent(id: ConjLessonId, ref: ConjReference = conjReference) {
  return ref.lessons.find((l) => l.id === id)!
}

// ---------- answers with a polite ending ----------

const swapMasu = (w: Written, ending: PoliteEnding): Written | undefined =>
  w.word.endsWith('ます') && w.reading.endsWith('ます')
    ? { word: w.word.slice(0, -2) + ENDING_JA[ending], reading: w.reading.slice(0, -2) + ENDING_JA[ending] }
    : undefined

/** The answer for a target: the form, or the ます-form with ません / ました / ませんでした. */
export function targetAnswer(c: Conjugable, t: LessonTarget): Conjugated | undefined {
  if (t.form === GROUP_KEY) return undefined
  const a = drillAnswer(c, t.form)
  if (!a || !t.ending) return a
  const main = swapMasu(a, t.ending)
  if (!main) return undefined
  return { ...main, alt: a.alt.map((x) => swapMasu(x, t.ending!)).filter((x): x is Written => !!x), exception: a.exception }
}

/** The way a learner might get the target wrong. */
function targetMistakes(c: Conjugable, t: LessonTarget, answer: Conjugated): Written[] {
  if (t.form === GROUP_KEY) return []
  if (!t.ending) return wrongForms(c, t.form, answer)
  const masu = drillAnswer(c, 'masu')
  return masu ? wrongForms(c, 'masu', masu).map((w) => swapMasu(w, t.ending!)).filter((w): w is Written => !!w) : []
}

const furi = (w: Written) => wordFurigana(w.word, w.reading)
const show = (c: Conjugable, w: Written): Written => (inKana(c) ? { word: w.reading, reading: w.reading } : w)
const same = (a: Written, b: Written) => a.word === b.word || a.reading === b.reading

/** The rule behind a target, with a worked example. */
function targetRule(c: Conjugable, t: LessonTarget): Localized | undefined {
  if (t.form === GROUP_KEY) return undefined
  const rule = ruleFor(c, t.form)
  if (!rule || !t.ending) return rule
  const answer = targetAnswer(c, t)!
  const end = ENDING_JA[t.ending]
  return {
    en: `${rule.en} Then change ます to ${end}: ${furi(answer)}.`,
    zhHant: `${rule.zhHant}再把「ます」改成「${end}」：「${furi(answer)}」。`,
  }
}

// ---------- the four kinds of question ----------

export interface LessonWord {
  v: VocabItem
  c: Conjugable
}

/** The words a lesson can use: verbs (or adjectives for the adjective lesson) the learner has been taught. */
export function lessonPool(id: ConjLessonId, taught: readonly VocabItem[]): LessonWord[] {
  const adj = id === 'adj'
  const out: LessonWord[] = []
  for (const v of taught) {
    const c = drillable(v, adj ? 'adj' : 'verb')
    if (!c || isVerbGroup(c.group) === adj || c.group === 'noun') continue
    // Every target of the lesson must exist for the word (an adjective without a past form is no use here).
    if (id !== 'groups' && !LESSON_TARGETS[id].every((t) => targetAnswer(c, t))) continue
    out.push({ v, c })
  }
  return out
}

/** Type the form (in kana). */
export function lessonTypeQuestion(w: LessonWord, t: LessonTarget): TypeQuestion | undefined {
  if (t.form === GROUP_KEY) return undefined
  if (!t.ending) return conjTypeQuestion(w.v, w.c, t.form)
  const answer = targetAnswer(w.c, t)
  if (!answer) return undefined
  return {
    kind: 'type',
    qid: qid('lesson-type'),
    key: conjKey(w.c, 'masu', t.ending),
    itemIds: [conjId(w.v.id, 'masu')],
    word: furi(w.c),
    reading: answer.reading,
    accept: [answer.word, ...answer.alt.flatMap((a) => [a.word, a.reading])],
    form: 'masu',
    ending: t.ending,
    answer: [answer, ...answer.alt].map(furi).join('／'),
    explain: targetRule(w.c, t),
  }
}

/** The word's other polite forms (行きます, 行きません … for 行きました). */
const otherEndings = (c: Conjugable, t: LessonTarget): Conjugated[] =>
  [{ form: 'masu' } as LessonTarget, ...POLITE_ENDINGS.map((ending): LessonTarget => ({ form: 'masu', ending }))]
    .filter((o) => o.ending !== t.ending)
    .map((o) => targetAnswer(c, o))
    .filter((x): x is Conjugated => !!x)

/** Every wrong choice a question on a polite ending can have, for the judges. */
export function endingWrongs(c: Conjugable, ending: PoliteEnding): Written[] {
  const t: LessonTarget = { form: 'masu', ending }
  const answer = targetAnswer(c, t)
  if (!answer) return []
  const right = show(c, answer)
  const out: Written[] = []
  for (const x of [...targetMistakes(c, t, answer), ...otherEndings(c, t)]) {
    const s = show(c, x)
    if (!same(s, right) && !out.some((o) => same(o, s))) out.push({ word: s.word, reading: s.reading })
  }
  return out
}

/** Choose the form among four (the ます-form lesson also offers the word's other polite endings). */
export function lessonChoiceQuestion(w: LessonWord, t: LessonTarget, allowed: ReadonlySet<ConjForm>, rng: Rng): McQuestion | undefined {
  if (t.form === GROUP_KEY) return conjGroupQuestion(w.v, w.c)
  if (!t.ending) return conjMcQuestion(w.v, w.c, t.form, rng, allowed)
  const answer = targetAnswer(w.c, t)
  if (!answer) return undefined
  const right = show(w.c, answer)
  const others = otherEndings(w.c, t)
  const wrong: Written[] = []
  for (const cand of [...shuffle(targetMistakes(w.c, t, answer), rng).slice(0, 2), ...shuffle(others, rng)]) {
    const s = show(w.c, cand)
    if (wrong.length < 3 && !same(s, right) && !wrong.some((x) => same(x, s))) wrong.push(s)
  }
  if (wrong.length < 3) return undefined
  const options = shuffle([right, ...wrong], rng)
  return {
    kind: 'mc',
    qid: qid('lesson-choice'),
    key: conjKey(w.c, 'masu', t.ending),
    variant: 'conj',
    itemIds: [conjId(w.v.id, 'masu')],
    form: 'masu',
    ending: t.ending,
    prompt: ja(furi(w.c)),
    hint: meaningHint(w.v),
    options: options.map((o) => ja(furi(o))),
    answer: options.indexOf(right),
    explain: targetRule(w.c, t),
  }
}

/** Four words in the target form, one of them wrong: which one? */
export function lessonSpotQuestion(pool: readonly LessonWord[], t: LessonTarget, rng: Rng): McQuestion | undefined {
  if (t.form === GROUP_KEY) return undefined
  const words = shuffle(pool.filter((w) => targetAnswer(w.c, t)), rng)
  for (const bad of words) {
    const answer = targetAnswer(bad.c, t)!
    const mistakes = targetMistakes(bad.c, t, answer).filter((m) => !same(m, answer) && !answer.alt.some((a) => same(a, m)))
    if (!mistakes.length) continue
    const wrong = mistakes[Math.floor(rng() * mistakes.length)]
    // Three others, all different words, from more than one group where possible.
    const rest: LessonWord[] = []
    for (const w of words) {
      if (rest.length === 3) break
      if (w === bad || w.c.word === bad.c.word || rest.some((r) => r.c.word === w.c.word)) continue
      const groups = new Set([bad.c.group, ...rest.map((r) => r.c.group)])
      if (rest.length === 2 && groups.size === 1 && words.some((o) => o.c.group !== bad.c.group && o !== bad && !rest.includes(o)) && w.c.group === bad.c.group) continue
      rest.push(w)
    }
    if (rest.length < 3) return undefined
    const prompt = (w: LessonWord) => (t.ending ? furi(w.c) : furi(drillPrompt(w.c, t.form as ConjForm)))
    const pair = (w: LessonWord, shown: Written) => `${prompt(w)} → ${furi(show(w.c, shown))}`
    const rows = shuffle([{ w: bad, text: pair(bad, wrong) }, ...rest.map((w) => ({ w, text: pair(w, targetAnswer(w.c, t)!) }))], rng)
    const at = rows.findIndex((r) => r.w === bad)
    const rule = targetRule(bad.c, t)
    return {
      kind: 'mc',
      qid: qid('lesson-spot'),
      key: conjKey(bad.c, t.form as ConjForm, t.ending),
      variant: 'conjSpot',
      itemIds: [conjId(bad.v.id, t.ending ? 'masu' : (t.form as ConjForm))],
      form: t.form as ConjForm,
      ending: t.ending,
      options: rows.map((r) => ja(r.text)),
      answer: at,
      explain: rule,
    }
  }
  return undefined
}

const adjType = (c: Conjugable): 'i' | 'na' => (c.group === 'i' ? 'i' : 'na')

/**
 * Four verbs, three of one group: which is the odd one out? Group 1 verbs that look like Group 2 (帰る, 入る)
 * and な-adjectives that end in い (きれい) are chosen as often as there are any. For adjectives the group is
 * the adjective type.
 */
export function lessonOddQuestion(pool: readonly LessonWord[], rng: Rng, ref: ConjReference = conjReference): McQuestion | undefined {
  const adj = pool.length > 0 && !isVerbGroup(pool[0].c.group)
  const groupOf = (w: LessonWord): string => (adj ? adjType(w.c) : String(w.c.group))
  // Every word shown must have one clear group; noun + する is Group 3 like する itself.
  const usable = pool.filter((w) => groupAskable(w.c))
  const byGroup = new Map<string, LessonWord[]>()
  for (const w of usable) byGroup.set(groupOf(w), [...(byGroup.get(groupOf(w)) ?? []), w])
  const tricky = (w: LessonWord) => (adj ? adjType(w.c) === 'na' && w.c.word.endsWith('い') : w.c.group === 1 && looksIchidan(w.c.reading))
  const majors = [...byGroup.entries()].filter(([, ws]) => ws.length >= 3)
  if (!majors.length) return undefined
  // Prefer the tricky case: three Group 2 verbs and a look-alike, three い-adjectives and きれい.
  const trickyOdd = shuffle(usable.filter(tricky), rng)
  const majorFor = (odd: LessonWord) => majors.filter(([g]) => g !== groupOf(odd))
  let odd: LessonWord | undefined
  let major: LessonWord[] | undefined
  if (trickyOdd.length && rng() < 0.5) {
    const o = trickyOdd[0]
    const target = adj ? byGroup.get('i') : byGroup.get('2')
    if (target && target.length >= 3) [odd, major] = [o, target]
  }
  if (!odd || !major) {
    const [g, ws] = majors[Math.floor(rng() * majors.length)]
    const others = usable.filter((w) => groupOf(w) !== g)
    if (!others.length) return undefined
    odd = others[Math.floor(rng() * others.length)]
    major = ws
    if (!majorFor(odd).length) return undefined
  }
  const three = shuffle(major.filter((w) => w.c.word !== odd!.c.word), rng).slice(0, 3)
  if (three.length < 3) return undefined
  const options = shuffle([odd, ...three], rng)
  const type = adjType(odd.c)
  return {
    kind: 'mc',
    qid: qid('lesson-odd'),
    key: `group:${groupOf(odd)}:${odd.c.word}`,
    variant: 'conjOdd',
    // Knowing an adjective's type is knowing its negative (きれいじゃない, not きれくない).
    itemIds: [conjId(odd.v.id, adj ? 'negative' : GROUP_KEY)],
    options: options.map((w) => ja(furi(w.c))),
    answer: options.indexOf(odd),
    explain: adj ? ref.adjectives.types[type].about : groupReason(odd.c, ref),
  }
}

// ---------- the drill ----------

export const LESSON_DRILL_SIZE = 12

/**
 * A lesson's drill: the lesson's targets come round in turn, each on a different word, as typed answers,
 * choices and spot-the-mistake questions, with odd-one-out questions mixed in. The verb-groups lesson asks
 * for the group and the odd one out.
 */
export function buildLessonDrill(id: ConjLessonId, taught: readonly VocabItem[], rng: Rng, size = LESSON_DRILL_SIZE): Question[] {
  const pool = lessonPool(id, taught)
  if (pool.length < 4) return []
  const allowed = formsTaughtBy(id)
  const targets = LESSON_TARGETS[id]
  const out: Question[] = []
  const used = new Set<string>()
  let queue: LessonTarget[] = []
  const pick = () => pool[Math.floor(rng() * pool.length)]
  for (let guard = 0; out.length < size && guard < size * 40; guard++) {
    const r = rng()
    let q: Question | undefined
    if (id === 'groups') {
      if (r < 0.4) q = lessonOddQuestion(pool, rng)
      else {
        // Look-alikes come up more often: they are the point of the lesson.
        const tricky = pool.filter((w) => w.c.group === 1 && looksIchidan(w.c.reading))
        const w = tricky.length && rng() < 0.3 ? tricky[Math.floor(rng() * tricky.length)] : pick()
        q = conjGroupQuestion(w.v, w.c)
      }
    } else {
      if (queue.length === 0) queue = shuffle(targets, rng)
      const t = queue[queue.length - 1]
      if (r < 0.15) q = lessonOddQuestion(pool, rng)
      else if (r < 0.35) q = lessonSpotQuestion(pool, t, rng)
      else {
        const w = pick()
        q = r < 0.7 ? (lessonTypeQuestion(w, t) ?? lessonChoiceQuestion(w, t, allowed, rng)) : (lessonChoiceQuestion(w, t, allowed, rng) ?? lessonTypeQuestion(w, t))
      }
      if (q && !(q.kind === 'mc' && q.variant === 'conjOdd')) queue.pop()
    }
    if (!q) continue
    // No word is asked twice in the same form (each polite ending counts as its own form).
    const ending = (q as { ending?: PoliteEnding }).ending
    const key = `${q.itemIds[0]}${ending ? `:${ending}` : ''}`
    if (used.has(key)) continue
    used.add(key)
    out.push(q)
  }
  return out
}

/** The same drill with words the learner was not asked for before, where there are any. */
export function freshLessonDrill(id: ConjLessonId, taught: readonly VocabItem[], rng: Rng, memory: Memory): Question[] {
  const slot = (q: Question) => `${q.itemIds[0]}|${'ending' in q ? q.ending : ''}`
  return freshen(() => buildLessonDrill(id, taught, rng), memory, conjShape, (a, b) => slot(a) === slot(b))
}

/** Example words for a lesson: one per group (or adjective type), with an irregular form when there is one. */
export function lessonExamples(id: ConjLessonId, taught: readonly VocabItem[], max = 4): { w: LessonWord; t: LessonTarget; answer: Conjugated }[] {
  const pool = lessonPool(id, taught)
  if (id === 'groups') return []
  const out: { w: LessonWord; t: LessonTarget; answer: Conjugated }[] = []
  const targets = LESSON_TARGETS[id]
  const add = (w: LessonWord | undefined, t: LessonTarget) => {
    if (!w || out.length >= max || out.some((o) => o.w.c.word === w.c.word)) return
    const answer = targetAnswer(w.c, t)
    if (answer) out.push({ w, t, answer })
  }
  const groups = id === 'adj' ? (['i', 'na'] as const) : ([1, 2, 3] as const)
  // The most common words first: the pool is in lesson order, and earlier lessons have the everyday words.
  groups.forEach((g, i) => add(pool.find((w) => w.c.group === g), targets[i % targets.length]))
  const irregular = pool.find((w) => targets.some((t) => targetAnswer(w.c, t)?.exception))
  if (irregular) add(irregular, targets.find((t) => targetAnswer(irregular.c, t)?.exception)!)
  for (const w of pool) add(w, targets[out.length % targets.length])
  return out
}

/** The kana a word's dictionary form ends in, for the て / た sound-change table. */
export function lastKana(c: Conjugable): string {
  return c.reading.slice(-1)
}

export const furiOf = furi
