/**
 * The kinds of practice question a learner sees, for mixing a session (never more than two of one kind in a
 * row), weighting it toward the kinds the learner gets wrong (the Mistakes list remembers the kind each
 * mistake was made in), and the Settings switches that turn kinds off.
 */
import { JLPT_PRACTICE, type TypeScope } from './jlptFormat.ts'
import type { Rng } from './rng.ts'
import type { Question } from './types.ts'

export const PRACTICE_TYPES = [
  'meaning',
  'listen',
  'typedReading',
  'flash',
  'match',
  'dictation',
  'odd',
  'synonym',
  'kanjiReading',
  'kanjiWriting',
  'context',
  'minimalPair',
  'fill',
  'typedCloze',
  'order',
  'build',
  'spot',
  'transform',
  'pattern',
  'reply',
  'numbers',
  'conj',
  'kanji',
  'kana',
  'topic',
  'reading',
  'listening',
  'write',
  'parts',
  'memory',
  // The written questions of the lessons (lib/drills.ts).
  'mistake',
  'similar',
  'usage',
  'partner',
  'sameKanji',
  'life',
] as const
export type PracticeType = (typeof PRACTICE_TYPES)[number]

/** Kinds a learner can switch off in Settings (meaning and fill stay: a lesson always has something to ask). */
export const SWITCHABLE = [
  'listen',
  'typedReading',
  'flash',
  'match',
  'dictation',
  'odd',
  'synonym',
  'kanjiReading',
  'kanjiWriting',
  'context',
  'minimalPair',
  'typedCloze',
  'order',
  'build',
  'spot',
  'transform',
  'pattern',
  'reply',
  'numbers',
  'write',
  'parts',
  'memory',
  'mistake',
  'similar',
  'usage',
  'partner',
  'sameKanji',
  'life',
] as const satisfies readonly PracticeType[]

/** The name of each switchable kind (an i18n key). */
export const TYPE_LABEL: Record<(typeof SWITCHABLE)[number], `quiz.type.${string}`> = {
  listen: 'quiz.type.wordListen',
  typedReading: 'quiz.type.typedReading',
  flash: 'quiz.type.flash',
  match: 'quiz.type.match',
  dictation: 'quiz.type.dictation',
  odd: 'quiz.type.odd',
  synonym: 'quiz.type.synonym',
  kanjiReading: 'quiz.type.kanjiReading',
  kanjiWriting: 'quiz.type.kanjiWriting',
  context: 'quiz.type.context',
  minimalPair: 'quiz.type.minimalPair',
  typedCloze: 'quiz.type.typedCloze',
  order: 'quiz.type.order',
  build: 'quiz.type.build',
  spot: 'quiz.type.spot',
  transform: 'quiz.type.transform',
  pattern: 'quiz.type.pattern',
  reply: 'quiz.type.reply',
  numbers: 'quiz.type.numbers',
  write: 'quiz.type.write',
  parts: 'quiz.type.parts',
  memory: 'quiz.type.memory',
  mistake: 'quiz.type.mistake',
  similar: 'quiz.type.similar',
  usage: 'quiz.type.usage',
  partner: 'quiz.type.partner',
  sameKanji: 'quiz.type.sameKanji',
  life: 'quiz.type.life',
}

/** The learner's practice preferences: kinds switched off in Settings, weights from the Mistakes list, a voice. */
export function typePrefs(offTypes: readonly string[], mistakes: MistakeKinds, voice: boolean, scope: TypeScope = 'all'): TypePrefs {
  return { off: new Set(effectiveOff(offTypes, scope)), weights: typeWeights(mistakes), voice }
}

/** Kinds that cannot be switched off one by one and are not in the exam's format: off when only JLPT types are wanted. */
export const SCOPE_OFF: readonly PracticeType[] = PRACTICE_TYPES.filter((t) => !(SWITCHABLE as readonly string[]).includes(t) && !JLPT_PRACTICE.has(t))

/** The kinds that are off: the switches, and with only JLPT types wanted the other kinds that have no switch. */
export function effectiveOff(offTypes: readonly string[], scope: TypeScope = 'all'): PracticeType[] {
  const off = offTypes.filter((t): t is PracticeType => (PRACTICE_TYPES as readonly string[]).includes(t))
  return [...new Set([...off, ...(scope === 'jlpt' ? SCOPE_OFF : [])])]
}

/** The switches a scope ticks: only JLPT types turns every other kind off, all types turns every kind on. */
export function switchesFor(scope: TypeScope): string[] {
  return scope === 'jlpt' ? SWITCHABLE.filter((t) => !JLPT_PRACTICE.has(t)) : []
}

/** Kinds that need the device's Japanese voice. */
export const NEEDS_VOICE: ReadonlySet<PracticeType> = new Set(['listen', 'dictation', 'minimalPair', 'numbers'])

export function practiceType(q: Question): PracticeType {
  if (q.drill) return q.drill
  switch (q.kind) {
    case 'flash':
      return 'flash'
    case 'match':
      return 'match'
    case 'order':
      return 'order'
    case 'build':
      return 'build'
    case 'spot':
      return 'spot'
    case 'write':
      return 'write'
    case 'parts':
      return 'parts'
    case 'memory':
      return 'memory'
    case 'type':
      if (q.variant === 'dictation') return 'dictation'
      if (q.variant === 'cloze') return 'typedCloze'
      if (q.variant === 'transform') return 'transform'
      if (q.variant === 'number') return 'numbers'
      if (q.variant === 'kanjiReading') return 'kanjiReading'
      if (q.form) return 'conj'
      if (q.input === 'romaji') return 'kana'
      return 'typedReading'
    case 'mc':
      switch (q.variant) {
        case 'ja2m':
        case 'meaningIn':
        case 'm2ja':
          return 'meaning'
        case 'listen':
          return 'listen'
        case 'fill':
        case 'particle':
          return 'fill'
        case 'pattern':
          return 'pattern'
        case 'odd':
          return 'odd'
        case 'reply':
          return 'reply'
        case 'synonym':
          return 'synonym'
        case 'minimalPair':
          return 'minimalPair'
        case 'conj':
        case 'conjGroup':
        case 'conjSpot':
        case 'conjOdd':
          return 'conj'
        case 'kanaRead':
        case 'kanaPick':
        case 'kanaListen':
          return 'kana'
        case 'kanjiRead':
          return 'kanjiReading'
        case 'kanjiWrite':
          return 'kanjiWriting'
        case 'context':
          return 'context'
        case 'kanjiOwnReading':
        case 'kanjiMeaning':
        case 'kanjiFill':
          return 'kanji'
        case 'topic':
          return 'topic'
        case 'listening':
          return 'listening'
        default:
          return 'reading'
      }
  }
}

/** Most questions of one kind in a row. */
export const MAX_RUN = 2

/** How many times a kind comes more than MAX_RUN times in a row. */
export function longRuns(questions: readonly Question[], max = MAX_RUN): number {
  let bad = 0
  let run = 0
  questions.forEach((q, i) => {
    run = i > 0 && practiceType(q) === practiceType(questions[i - 1]) ? run + 1 : 1
    if (run > max) bad++
  })
  return bad
}

/**
 * The questions in a mixed order with no more than `max` of one kind in a row, where the kinds allow it:
 * each turn takes the next question of the kind with the most left that may come next. A matching or memory game
 * stays last.
 */
export const isGame = (q: Question) => q.kind === 'match' || q.kind === 'memory'

export function mixTypes<T extends Question>(questions: readonly T[], rng: Rng, max = MAX_RUN): T[] {
  return [...mixBy(questions.filter((q) => !isGame(q)), practiceType, rng, max), ...questions.filter(isGame)]
}

/** mixTypes for anything with a kind (custom quiz questions carry their source and type around the question). */
export function mixBy<T, K>(items: readonly T[], kindOf: (x: T) => K, rng: Rng, max = MAX_RUN, before: readonly K[] = []): T[] {
  const queues = new Map<K, T[]>()
  for (const q of items) {
    const t = kindOf(q)
    queues.set(t, [...(queues.get(t) ?? []), q])
  }
  const out: T[] = []
  while ([...queues.values()].some((x) => x.length)) {
    // `before`: the kinds that come just before these (a long quiz is mixed a part at a time).
    const tail = [...(out.length < max ? before : []), ...out.slice(-max).map(kindOf)].slice(-max)
    const blocked = tail.length === max && tail.every((t) => t === tail[0]) ? tail[0] : undefined
    const open = [...queues.entries()].filter(([t, x]) => x.length && t !== blocked)
    const pool = open.length ? open : [...queues.entries()].filter(([, x]) => x.length)
    const most = Math.max(...pool.map(([, x]) => x.length))
    const top = pool.filter(([, x]) => x.length === most)
    const [, queue] = top[Math.floor(rng() * top.length)]
    out.push(queue.shift()!)
  }
  return out
}

/** The Mistakes list: each entry may say which kind of question it was missed in. */
export type MistakeKinds = Readonly<Record<string, { t?: string }>>

/**
 * Weight of each kind: 1, up to 3 for the kinds most of the learner's current mistakes were made in, so a
 * session asks more of what the learner finds hard.
 */
export function typeWeights(mistakes: MistakeKinds): Partial<Record<PracticeType, number>> {
  const counts = new Map<string, number>()
  for (const m of Object.values(mistakes)) if (m.t) counts.set(m.t, (counts.get(m.t) ?? 0) + 1)
  const total = [...counts.values()].reduce((a, b) => a + b, 0)
  const out: Partial<Record<PracticeType, number>> = {}
  for (const [t, n] of counts) if ((PRACTICE_TYPES as readonly string[]).includes(t)) out[t as PracticeType] = 1 + 2 * (n / total)
  return out
}

/** What a session builder needs to know about the learner: kinds switched off, the weights, a voice. */
export interface TypePrefs {
  off?: ReadonlySet<PracticeType>
  weights?: Partial<Record<PracticeType, number>>
  voice?: boolean
}

export function typeAllowed(t: PracticeType, prefs: TypePrefs | undefined): boolean {
  if (prefs?.off?.has(t)) return false
  if (NEEDS_VOICE.has(t) && prefs?.voice === false) return false
  return true
}

/**
 * Picks one kind among those that can be made: weighted by the learner's weak spots and by how few of the
 * kind the session has so far, so every kind gets its turn.
 */
export function pickType<K extends PracticeType>(candidates: readonly K[], used: ReadonlyMap<PracticeType, number>, prefs: TypePrefs | undefined, rng: Rng): K | undefined {
  const ok = candidates.filter((t) => typeAllowed(t, prefs))
  if (!ok.length) return undefined
  const w = ok.map((t) => (prefs?.weights?.[t] ?? 1) / (1 + (used.get(t) ?? 0)) ** 2)
  let r = rng() * w.reduce((a, b) => a + b, 0)
  for (let i = 0; i < ok.length; i++) {
    r -= w[i]
    if (r <= 0) return ok[i]
  }
  return ok[ok.length - 1]
}
