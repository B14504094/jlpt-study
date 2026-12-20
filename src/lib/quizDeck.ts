/**
 * The questions of a custom quiz of any size, or without end.
 *
 * First a plan: which item is asked, from which source, as which type and in what order. It is a light list, so
 * thousands of questions take a few milliseconds. The questions themselves are made in chunks, when the learner gets
 * to them. Everything comes from the seed, and each question has its own random numbers (from the seed and its item),
 * so a question is the same whatever the size of the quiz, and whether or not the ones before it were made. A quiz
 * left half done is picked up by its items, also when an update has changed the lessons since.
 */
import {
  SHORT_MAX,
  availableUnits,
  buildQuiz,
  fnv,
  practiceKindOf,
  quizFingerprint,
  typesForMode,
  type QType,
  type QuizConfig,
  type QuizContent,
  type QuizQuestion,
  type Unit,
} from './customQuiz.ts'
import { mixBy, practiceType, type PracticeType } from './practiceTypes.ts'
import { mulberry32, shuffle } from './rng.ts'

/** One place in a quiz: what is asked there. `id` is unique in the quiz and stays the same for the same seed. */
export interface Slot {
  id: string
  source: string
  type: QType
}

export interface QuizDeck {
  /** null: no end (Practice until the learner stops). */
  total: number | null
  /** How many questions the sources have, each asked once. */
  available: number
  slot: (i: number) => Slot | undefined
  at: (i: number) => QuizQuestion | undefined
  /** The question for an item of this quiz, wherever it is; undefined when the lessons no longer have it. */
  find: (id: string, type: QType) => QuizQuestion | undefined
  /** Tells apart two versions of the content: every item and type, and the whole text of the first questions. */
  fingerprint: () => string
}

/** Questions made at a time. */
export const CHUNK = 25
/** Chunks kept: the ones before are made again if the learner goes back. */
const KEEP = 12
/** The kinds are mixed this many questions at a time. */
const WINDOW = 50

/** A number from the seed and some text: the same on every device. */
const mix = (seed: number, ...parts: (string | number)[]) => Math.floor(mulberry32(fnv(`${seed}|${parts.join('|')}`))() * 0x100000000)

/** Whether an item can be asked as a type depends only on the item (tests/quiz-deck.test.ts), so any random numbers will do. */
const makeable = (u: Unit, type: QType) => u.types.includes(type) && !!u.make(type, mulberry32(1))

interface Pool {
  sources: { source: string; units: Unit[] }[]
  size: number
}

/** Every item that can really be asked with the chosen types, by source. */
function poolOf(config: QuizConfig, content: QuizContent): Pool {
  const types = typesForMode(config.types, config.mode)
  const sources = [...availableUnits(config, content).entries()]
    .map(([source, units]) => ({ source, units: units.filter((u) => types.some((t) => makeable(u, t))) }))
    .filter((x) => x.units.length > 0)
  return { sources, size: sources.reduce((n, x) => n + x.units.length, 0) }
}

/** The pool of the last selection: the builder asks again for every change of the size, order or timer. */
let lastPool: { content: QuizContent; key: string; pool: Pool } | undefined
function cachedPool(config: QuizConfig, content: QuizContent): Pool {
  const key = JSON.stringify([config.sources, config.lists, config.types, config.mode])
  if (lastPool?.content !== content || lastPool.key !== key) lastPool = { content, key, pool: poolOf(config, content) }
  return lastPool.pool
}

interface Planned extends Slot {
  unit: Unit
  kind: PracticeType
}

/** A later round of an endless quiz asks an item again under another id. */
const slotId = (key: string, round: number) => (round ? `${key}~${round}` : key)

function plannedDeck(config: QuizConfig, content: QuizContent, seed: number): QuizDeck {
  const pool = cachedPool(config, content)
  const endless = config.count === 'endless' && pool.size > 0
  const want = typeof config.count === 'number' ? Math.min(config.count, pool.size) : pool.size
  const total = endless ? null : want
  const types = typesForMode(config.types, config.mode)
  const units = new Map<string, { unit: Unit; source: string }>()
  for (const { source, units: us } of pool.sources) for (const unit of us) units.set(unit.key, { unit, source })

  const make = (id: string, unit: Unit, source: string, type: QType): QuizQuestion | undefined => {
    const q = unit.make(type, mulberry32(mix(seed, 'q', id)))
    return q && { q: { ...q, qid: `cq-${id}-${type}` }, source, type }
  }

  // Each source takes its types in turn, in an order of its own, and goes on with them in the next round.
  const queues = pool.sources.map(({ source, units: us }) => ({
    source,
    units: us,
    rotation: shuffle(
      types.filter((t) => us.some((u) => u.types.includes(t))),
      mulberry32(mix(seed, 'types', source)),
    ),
    turn: 0,
  }))
  const askedAs = new Map<string, QType>()
  const slots: Planned[] = []
  let round = 0

  /** Plan every item once more (an endless quiz), or the questions of the quiz. */
  const planRound = () => {
    const r = round++
    const order = new Map(queues.map((q) => [q, mix(seed, r, 'source', q.source)]))
    let open = queues
      .map((q) => {
        const rank = new Map(q.units.map((u) => [u, mix(seed, r, u.key)]))
        return { q, units: [...q.units].sort((a, b) => rank.get(a)! - rank.get(b)! || (a.key < b.key ? -1 : 1)), next: 0 }
      })
      .sort((a, b) => order.get(a.q)! - order.get(b.q)! || (a.q.source < b.q.source ? -1 : 1))
    const picked: Planned[] = []
    // Sources take turns, so the questions spread evenly; one that runs out leaves its turns to the others.
    while (picked.length < want && open.length) {
      for (const o of open) {
        if (picked.length >= want) break
        const unit = o.units[o.next++]
        const { rotation } = o.q
        // Another type than the last time this item was asked, where it has one.
        let type: QType | undefined
        for (let k = 0; k < rotation.length; k++) {
          const t = rotation[(o.q.turn + k) % rotation.length]
          if (!makeable(unit, t)) continue
          type ??= t
          if (t !== askedAs.get(unit.key)) {
            type = t
            break
          }
        }
        o.q.turn++
        if (!type) continue
        askedAs.set(unit.key, type)
        const id = slotId(unit.key, r)
        // A kanji question can take several forms: only the question itself tells its kind.
        const made = unit.key.includes('-k-') ? make(id, unit, o.q.source, type) : undefined
        picked.push({ id, source: o.q.source, type, unit, kind: made ? practiceType(made.q) : practiceKindOf(type) })
      }
      open = open.filter((o) => o.next < o.units.length)
    }
    let out: Planned[]
    if (config.order === 'grouped') {
      const at = new Map(pool.sources.map((s, i) => [s.source, i]))
      out = picked.sort((a, b) => at.get(a.source)! - at.get(b.source)!)
    } else {
      // Mixed: never more than two questions of one kind in a row, where the kinds allow it.
      out = []
      for (let i = 0; i < picked.length; i += WINDOW) {
        const rng = mulberry32(mix(seed, r, 'mix', i))
        const before = [...slots.slice(-2), ...out.slice(-2)].slice(-2).map((x) => x.kind)
        out.push(...mixBy(shuffle(picked.slice(i, i + WINDOW), rng), (x) => x.kind, rng, undefined, before))
      }
    }
    if (r > 0) {
      // What was asked at the end of the last round does not come back at the start of this one.
      const gap = Math.min(10, Math.floor(pool.size / 2))
      const recent = new Set(slots.slice(slots.length - gap).map((x) => x.unit.key))
      const first = out.filter((x) => !recent.has(x.unit.key)).slice(0, gap)
      const taken = new Set(first)
      out = [...first, ...out.filter((x) => !taken.has(x))]
    }
    slots.push(...out)
  }

  const planned = (i: number): Planned | undefined => {
    if (i < 0 || pool.size === 0) return undefined
    if (!round) planRound()
    while (endless && i >= slots.length) planRound()
    return slots[i]
  }

  const chunks = new Map<number, (QuizQuestion | undefined)[]>()
  const at = (i: number) => {
    if (!planned(i)) return undefined
    const n = Math.floor(i / CHUNK)
    let chunk = chunks.get(n)
    if (!chunk) {
      chunk = []
      for (let k = n * CHUNK; k < (n + 1) * CHUNK; k++) {
        const s = planned(k)
        if (!s) break
        chunk.push(make(s.id, s.unit, s.source, s.type))
      }
      if (chunks.size >= KEEP) chunks.delete(chunks.keys().next().value!)
    } else chunks.delete(n)
    chunks.set(n, chunk)
    return chunk[i % CHUNK]
  }

  return {
    total,
    available: pool.size,
    slot: planned,
    at,
    find: (id, type) => {
      const found = units.get(id.split('~')[0])
      return found && makeable(found.unit, type) ? make(id, found.unit, found.source, type) : undefined
    },
    fingerprint: () => {
      planned(0)
      const first = Array.from({ length: CHUNK }, (_, i) => at(i)).filter((x) => x !== undefined)
      return fnv(`${slots.slice(0, pool.size).map((s) => `${s.source}|${s.id}|${s.type}`).join('\n')}\n${quizFingerprint(first)}`).toString(36)
    },
  }
}

/** Questions that were made all at once: path reviews, and links from before the long quizzes. */
export function listDeck(questions: readonly QuizQuestion[]): QuizDeck {
  const slots = questions.map((x) => ({ id: x.q.qid, source: x.source, type: x.type }))
  const byId = new Map(questions.map((x) => [x.q.qid, x]))
  return {
    total: questions.length,
    available: questions.length,
    slot: (i) => slots[i],
    at: (i) => questions[i],
    find: (id, type) => {
      const x = byId.get(id)
      return x?.type === type ? x : undefined
    },
    fingerprint: () => quizFingerprint(questions),
  }
}

/** The questions of a quiz: the same ones for the same selection, seed and reader. */
export function quizDeck(config: QuizConfig, content: QuizContent, seed: number): QuizDeck {
  const own = config.reader && config.reader !== content.reader ? { ...content, reader: config.reader } : content
  if (config.v !== 2) return listDeck(buildQuiz({ ...config, count: typeof config.count === 'number' ? config.count : SHORT_MAX }, own, seed))
  return plannedDeck(config, own, seed)
}

/** Some of a quiz's questions, in this order (those that were wrong). Ones the lessons no longer have are left out. */
export function pickDeck(deck: QuizDeck, picked: readonly Slot[]): QuizDeck {
  const slots = picked.filter((s) => deck.find(s.id, s.type))
  return { ...deck, total: slots.length, available: slots.length, slot: (i) => slots[i], at: (i) => slots[i] && deck.find(slots[i].id, slots[i].type) }
}

/** Every slot of a quiz that has an end. */
export function allSlots(deck: QuizDeck): Slot[] {
  return Array.from({ length: deck.total ?? 0 }, (_, i) => deck.slot(i)!)
}

/**
 * A quiz picked up again: first the questions that were answered, then the rest. Usually that is the quiz as it is;
 * after an update of the lessons its order may differ, and then nothing answered is asked twice.
 * `kept` says which of the answers still have their question.
 */
export function resumeDeck(deck: QuizDeck, done: readonly Pick<Slot, 'id' | 'type'>[]): { deck: QuizDeck; kept: boolean[] } {
  if (done.every((d, i) => deck.slot(i)?.id === d.id && deck.slot(i)?.type === d.type)) return { deck, kept: done.map(() => true) }
  const list: Slot[] = []
  const kept = done.map((d) => {
    const x = deck.find(d.id, d.type)
    if (x) list.push({ id: d.id, type: d.type, source: x.source })
    return !!x
  })
  const asked = new Set(list.map((s) => s.id))
  let next = 0
  const slot = (i: number): Slot | undefined => {
    while (list.length <= i) {
      const s = deck.slot(next++)
      if (!s) return undefined
      if (!asked.has(s.id)) list.push(s)
    }
    return list[i]
  }
  const total = deck.total === null ? null : Math.max(asked.size, deck.total)
  const cut = (i: number) => (total !== null && i >= total ? undefined : slot(i))
  return {
    deck: {
      ...deck,
      total,
      slot: cut,
      at: (i) => {
        const s = cut(i)
        return s && deck.find(s.id, s.type)
      },
    },
    kept,
  }
}

// ---------- time ----------

/** Seconds a question of each type takes, at about the pace of the exam. */
const SECONDS: Record<QType, number> = {
  meaning: 15,
  kanjiReading: 20,
  kanjiWriting: 20,
  context: 30,
  wordListen: 15,
  typedReading: 25,
  grammarFill: 30,
  order: 50,
  pattern: 25,
  kanji: 20,
  topic: 30,
  conjChoice: 20,
  conjTyped: 30,
  reading: 90,
  listening: 75,
  dictation: 30,
  odd: 30,
  synonym: 25,
  minimalPair: 20,
  typedCloze: 40,
  build: 50,
  spot: 40,
  transform: 50,
  reply: 30,
  numbers: 25,
  parts: 30,
  write: 40,
}

/** A fitting time for these questions, from how many there are and their types: the whole quiz in minutes, one question in seconds. */
export function suggestedTime(slots: readonly Pick<Slot, 'type'>[]): { minutes: number; seconds: number } {
  if (!slots.length) return { minutes: 1, seconds: 30 }
  const sum = slots.reduce((n, s) => n + SECONDS[s.type], 0)
  const minutes = sum / 60
  // In steps that read well: 1, 5 or 10 minutes.
  const step = minutes <= 10 ? 1 : minutes <= 60 ? 5 : 10
  return { minutes: Math.max(1, Math.ceil(minutes / step) * step), seconds: Math.max(10, Math.ceil(sum / slots.length / 5) * 5) }
}
