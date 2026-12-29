/**
 * The questions of a custom quiz of any size.
 *
 * First a plan: which item is asked, from which source, as which type and in what order. It is a light list, so
 * thousands of questions take a few milliseconds. The questions themselves are made in chunks, when the learner gets
 * to them. Everything comes from the seed, and each question has its own random numbers (from the seed and its item),
 * so a question is the same whatever the size of the quiz, and whether or not the ones before it were made. A quiz
 * left half done is picked up by its items, also when an update has changed the lessons since.
 */
import {
  readingsApart,
  PICK_MAX,
  PICK_WIDTH,
  QTYPES,
  SHORT_MAX,
  availableUnits,
  buildQuiz,
  fnv,
  isPersonal,
  practiceKindOf,
  quizFingerprint,
  typesForMode,
  type QType,
  type QuizConfig,
  type QuizContent,
  type QuizQuestion,
  type Unit,
} from './customQuiz.ts'
import type { Level } from '../data/schema.ts'
import { freshness, type Memory } from './asked.ts'
import { freshStart, startCost } from './opening.ts'
import { signature } from './practiceMix.ts'
import { mixBy, practiceType, type PracticeType } from './practiceTypes.ts'
import { mulberry32, randomSeed, shuffle } from './rng.ts'

/** One place in a quiz: what is asked there. `id` is unique in the quiz and stays the same for the same seed. */
export interface Slot {
  id: string
  source: string
  type: QType
}

type Answered = readonly Pick<Slot, 'id' | 'type'>[]

export interface QuizDeck {
  total: number
  /** How many questions the sources have, each asked once. */
  available: number
  slot: (i: number) => Slot | undefined
  at: (i: number) => QuizQuestion | undefined
  /** The question for an item of this quiz, wherever it is; undefined when the lessons no longer have it. */
  find: (id: string, type: QType) => QuizQuestion | undefined
  /** Tells apart two versions of the content: every item and type, and the whole text of the first questions. */
  fingerprint: () => string
  /**
   * An old quiz with questions that are not asked any more: `at` and `slot` have others in their place, or none. This
   * gives the deck where the questions answered already are as they were; `now` says where a question of it went.
   */
  keeping?: (answered: Answered) => QuizDeck
  now?: (id: string) => Slot | undefined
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

/** The content with a quiz's own rules; the same object for the same rules. */
const ruled = new WeakMap<QuizContent, Map<string, QuizContent>>()
function withRules(content: QuizContent, rules: Pick<QuizContent, 'reader' | 'legacy' | 'allVerbs'>): QuizContent {
  let byRules = ruled.get(content)
  if (!byRules) ruled.set(content, (byRules = new Map()))
  const key = JSON.stringify([rules.reader, rules.legacy, rules.allVerbs])
  let own = byRules.get(key)
  if (!own) byRules.set(key, (own = { ...content, ...rules }))
  return own
}

/** The pool of the last selection: the builder asks again for every change of the size, order or timer. */
let lastPool: { content: QuizContent; key: string; pool: Pool } | undefined
function cachedPool(config: QuizConfig, content: QuizContent): Pool {
  const key = JSON.stringify([config.sources, config.lists, config.types, config.mode, content.reader, content.legacy, content.allVerbs])
  if (lastPool?.content !== content || lastPool.key !== key) lastPool = { content, key, pool: poolOf(config, content) }
  return lastPool.pool
}

interface Planned extends Slot {
  unit: Unit
  kind: PracticeType
}

function plannedDeck(config: QuizConfig, content: QuizContent, seed: number): QuizDeck {
  const pool = cachedPool(config, content)
  const total = typeof config.count === 'number' ? Math.min(config.count, pool.size) : pool.size
  const types = typesForMode(config.types, config.mode)
  const units = new Map<string, { unit: Unit; source: string }>()
  for (const { source, units: us } of pool.sources) for (const unit of us) units.set(unit.key, { unit, source })

  // Which words each kanji may not ask about, worked out when the first question is made.
  let asked: ReturnType<typeof readingsApart> | undefined
  const make = (id: string, unit: Unit, source: string, type: QType): QuizQuestion | undefined => {
    if (!content.legacy) asked ??= readingsApart([...units.values()].map((x) => x.unit), new Set(types), (key) => mulberry32(mix(seed, 'word', key)))
    const q = unit.make(type, mulberry32(mix(seed, 'q', id)), asked?.get(id))
    return q && { q: { ...q, qid: `cq-${id}-${type}` }, source, type }
  }

  // Each source takes its types in turn, in an order of its own.
  const queues = pool.sources.map(({ source, units: us }) => ({
    source,
    units: us,
    rotation: shuffle(
      types.filter((t) => us.some((u) => u.types.includes(t))),
      mulberry32(mix(seed, 'types', source)),
    ),
    turn: 0,
  }))

  const placed = (id: string, unit: Unit, source: string, type: QType): Planned => {
    // A kanji question can take several forms: only the question itself tells its kind.
    const made = unit.key.includes('-k-') ? make(id, unit, source, type) : undefined
    return { id, source, type, unit, kind: made ? practiceType(made.q) : practiceKindOf(type) }
  }

  /** The questions named in the quiz itself (`pick`), as far as they are still there. */
  const picks = (): Planned[] => {
    if (!config.pick) return []
    const byHash = new Map([...units].map(([id, x]) => [unitHash(id), { id, ...x }]))
    const out: Planned[] = []
    for (let i = 0; i < config.pick.length && out.length < total; i += PICK_WIDTH) {
      const x = byHash.get(config.pick.slice(i, i + PICK_WIDTH - 1))
      const type = QTYPES[parseInt(config.pick[i + PICK_WIDTH - 1], 36)]
      if (x && type && makeable(x.unit, type) && !out.some((o) => o.id === x.id)) out.push(placed(x.id, x.unit, x.source, type))
    }
    return out
  }

  // The 0 is part of the random numbers since the first version: without it every link would give other questions.
  const plan = (): Planned[] => {
    const order = new Map(queues.map((q) => [q, mix(seed, 0, 'source', q.source)]))
    let open = queues
      .map((q) => {
        const rank = new Map(q.units.map((u) => [u, mix(seed, 0, u.key)]))
        return { q, units: [...q.units].sort((a, b) => rank.get(a)! - rank.get(b)! || (a.key < b.key ? -1 : 1)), next: 0 }
      })
      .sort((a, b) => order.get(a.q)! - order.get(b.q)! || (a.q.source < b.q.source ? -1 : 1))
    const picked: Planned[] = picks()
    const named = new Set(picked.map((p) => p.id))
    // Sources take turns, so the questions spread evenly; one that runs out leaves its turns to the others.
    while (picked.length < total && open.length) {
      for (const o of open) {
        if (picked.length >= total) break
        const unit = o.units[o.next++]
        if (named.has(unit.key)) continue
        const { rotation } = o.q
        const turn = rotation.map((_, k) => rotation[(o.q.turn + k) % rotation.length])
        const type = (unit.prefer && rotation.includes(unit.prefer) ? [unit.prefer, ...turn] : turn).find((t) => makeable(unit, t))
        o.q.turn++
        if (!type) continue
        picked.push(placed(unit.key, unit, o.q.source, type))
      }
      open = open.filter((o) => o.next < o.units.length)
    }
    if (config.order === 'grouped') {
      const at = new Map(pool.sources.map((s, i) => [s.source, config.personalLater && isPersonal(s.source) ? pool.sources.length + i : i]))
      return picked.sort((a, b) => at.get(a.source)! - at.get(b.source)!)
    }
    // Mixed: never more than two questions of one kind in a row, where the kinds allow it.
    const out: Planned[] = []
    for (let i = 0; i < picked.length; i += WINDOW) {
      const rng = mulberry32(mix(seed, 0, 'mix', i))
      out.push(...mixBy(shuffle(picked.slice(i, i + WINDOW), rng), (x) => x.kind, rng, undefined, out.slice(-2).map((x) => x.kind)))
    }
    if (config.personalLater && out[0] && isPersonal(out[0].source)) {
      // The first of another source comes to the front, one that makes no row of three of a kind.
      const rows = (i: number) => [out[i], ...out.slice(0, i), ...out.slice(i + 1, WINDOW)].filter((x, k, xs) => k > 1 && x.kind === xs[k - 1].kind && x.kind === xs[k - 2].kind).length
      const others = out.slice(0, WINDOW).flatMap((x, i) => (isPersonal(x.source) ? [] : [i]))
      const least = Math.min(...others.map(rows))
      const i = others.find((k) => rows(k) === least)
      if (i !== undefined) out.unshift(...out.splice(i, 1))
    }
    return out
  }

  // Planned when the first question is needed: the builder only wants the numbers.
  let slots: Planned[] | undefined
  const planned = (i: number): Planned | undefined => (slots ??= plan())[i]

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
      const found = units.get(id)
      return found && makeable(found.unit, type) ? make(id, found.unit, found.source, type) : undefined
    },
    fingerprint: () => {
      const first = Array.from({ length: CHUNK }, (_, i) => at(i)).filter((x) => x !== undefined)
      return fnv(`${(slots ??= plan()).map((s) => `${s.source}|${s.id}|${s.type}`).join('\n')}\n${quizFingerprint(first)}`).toString(36)
    },
  }
}

const unitHash = (id: string) => fnv(id).toString(36).padStart(PICK_WIDTH - 1, '0').slice(-(PICK_WIDTH - 1))

/**
 * For a new quiz with a number of questions, some of which the learner was asked before: which ones to ask (`pick`), so
 * that new ones come first and then those from longest ago. The sources and the types take turns as in every quiz.
 * Undefined when there is nothing to choose: all of them are asked, or none was asked before.
 */
export function pickUnseen(config: QuizConfig, content: QuizContent, seed: number, memory: Memory): string | undefined {
  if (config.v !== 3 || typeof config.count !== 'number' || config.count > PICK_MAX || config.pick) return undefined
  const rules = withRules(content, { reader: config.reader ?? content.reader, legacy: false, allVerbs: !!config.allVerbs })
  const pool = cachedPool(config, rules)
  const total = Math.min(config.count, pool.size)
  if (total === pool.size) return undefined
  const types = typesForMode(config.types, config.mode)
  const words = readingsApart(pool.sources.flatMap((s) => s.units), new Set(types), (key) => mulberry32(mix(seed, 'word', key)))
  const by = <T>(xs: readonly T[], rank: (x: T) => number) => xs.map((x) => [x, rank(x)] as const).sort((a, b) => a[1] - b[1]).map(([x]) => x)
  type Choice = { id: string; type: QType; round: number }
  let met = false
  let open = by(
    pool.sources.map(({ source, units }) => ({
      units: by(units, (u) => mix(seed, 0, u.key)),
      rotation: shuffle(types.filter((t) => units.some((u) => u.types.includes(t))), mulberry32(mix(seed, 'types', source))),
      source,
      turn: 0,
      next: 0,
      old: [] as Choice[],
    })),
    (o) => mix(seed, 0, 'source', o.source),
  )
  /** The next item of a source with a question that is new; those without one wait. */
  const nextNew = (o: (typeof open)[number]): Choice | undefined => {
    while (o.next < o.units.length) {
      const unit = o.units[o.next++]
      const turn = o.rotation.map((_, k) => o.rotation[(o.turn + k) % o.rotation.length])
      let oldest: Choice | undefined
      for (const type of unit.prefer && o.rotation.includes(unit.prefer) ? [unit.prefer, ...turn] : turn) {
        const q = unit.types.includes(type) ? unit.make(type, mulberry32(mix(seed, 'q', unit.key)), words.get(unit.key)) : undefined
        if (!q) continue
        const round = freshness(signature(q), memory)
        if (round) met = true
        if (!oldest || round < oldest.round) oldest = { id: unit.key, type, round }
        if (!round) break
      }
      if (!oldest) continue
      if (oldest.round === 0) {
        o.turn++
        return oldest
      }
      o.old.push(oldest)
    }
    return undefined
  }
  const out: Choice[] = []
  const waiting: Choice[] = []
  while (out.length < total && open.length) {
    open = open.filter((o) => {
      if (out.length >= total) return true
      const x = nextNew(o)
      if (x) out.push(x)
      else waiting.push(...o.old)
      return !!x
    })
  }
  if (!met) return undefined
  out.push(...waiting.sort((a, b) => a.round - b.round).slice(0, total - out.length))
  return out.map((x) => `${unitHash(x.id)}${QTYPES.indexOf(x.type).toString(36)}`).join('')
}

/** Draws of a new quiz to choose from. */
const NEW_DRAWS = 8

/**
 * A new quiz for the learner (not one that was made before, or that a friend sent): it asks what is new first
 * (pickUnseen), and it does not begin with what another exercise began with lately, nor with a mistake or a due card
 * when it has other sources: those are the same few in every quiz. Another beginning is another seed, so that the
 * address says all of it.
 */
export function newQuiz(config: QuizConfig, content: QuizContent, seed: number, memory: Memory, starts: readonly string[], draw: () => number = randomSeed): { config: QuizConfig; seed: number } {
  if (config.v !== 3 || config.pick) return { config, seed }
  const mixed = config.sources.some(isPersonal) && !config.sources.every(isPersonal)
  const base: QuizConfig = mixed ? { ...config, personalLater: true } : config
  let best: { config: QuizConfig; seed: number; cost: number } | undefined
  for (let i = 0; i < NEW_DRAWS && best?.cost !== 0; i++) {
    const s = i ? draw() : seed
    const pick = pickUnseen(base, content, s, memory)
    const made = pick ? { ...base, pick } : base
    const first = quizDeck(made, content, s).at(0)
    const cost = first ? startCost(first.q, starts) : 0
    if (!best || cost < best.cost) best = { config: made, seed: s, cost }
  }
  return { config: best!.config, seed: best!.seed }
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

/** What a path review asks besides its own questions, and what it prefers (pages/reviewMix.ts). */
export interface ReviewMix {
  /** Due cards, the most needed first: they are chosen before the others of the review. */
  first: readonly string[]
  /** Items of the level below in the order of need, what their questions are made of, and how many are wanted. */
  below?: { ids: readonly string[]; content: QuizContent; sourceOf: (id: string) => string; level: Level; count: number }
  /** What the last exercises began with: this one begins with another of its own questions. Without it the order is as drawn. */
  starts?: readonly string[]
}

const inOrder = (ids: readonly string[]): Map<string, number> => new Map(ids.map((id, i) => [id, i]))

/** The questions of a path review: as many as `config` says, those about the level below among them. */
export function reviewDeck(config: QuizConfig & { count: number }, content: QuizContent, seed: number, { first, below, starts }: ReviewMix): QuizDeck {
  const rules = (c: QuizContent) => withRules(c, { reader: c.reader, legacy: false, allVerbs: false })
  let ids = below?.ids ?? []
  let back: QuizQuestion[] = []
  let own: QuizQuestion[] = []
  // A word that a kanji of this level is asked with is not asked a second time.
  for (let i = 0; i < 4; i++) {
    back = below && ids.length ? buildQuiz({ ...config, sources: ['due'], lists: { due: [...ids] }, count: below.count }, rules(below.content), seed, inOrder(ids)) : []
    own = buildQuiz({ ...config, count: config.count - back.length }, rules(content), seed, inOrder(first))
    const keys = new Set(own.map((x) => x.q.key))
    const twice = back.filter((x) => x.q.key && keys.has(x.q.key)).map((x) => x.unit)
    if (!twice.length) break
    ids = ids.filter((id) => !twice.includes(id))
  }
  const opened = (all: readonly QuizQuestion[]) => listDeck(starts ? freshStart(all, starts, (x) => x.q) : all)
  if (!below || !back.length) return opened(own)
  const labelled = back.map((x, i) => ({ ...x, source: below.sourceOf(x.unit!), q: { ...x.q, qid: `cb${i + 1}-${x.unit}`, label: below.level } }))
  const rng = mulberry32(mix(seed, 'below'))
  return opened(mixBy(shuffle([...own, ...labelled], rng), (x) => practiceType(x.q), rng))
}

/** The questions of a quiz: the same ones for the same selection, seed and reader. */
export function quizDeck(config: QuizConfig, content: QuizContent, seed: number): QuizDeck {
  const now = withRules(content, { reader: config.reader ?? content.reader, legacy: false, allVerbs: config.v === 3 && !!config.allVerbs })
  if (config.v === 3) return plannedDeck(config, now, seed)
  const short = { ...config, count: typeof config.count === 'number' ? config.count : SHORT_MAX }
  if (content.pathReview) return listDeck(buildQuiz(short, now, seed))
  const then = withRules(content, { reader: now.reader, legacy: true, allVerbs: false })
  if (config.v === 2) return updatedDeck(plannedDeck(config, then, seed), config, now, seed)
  const questions = buildQuiz(short, then, seed)
  return updatedDeck(listDeck(questions), config, now, seed, new Map(questions.map((x) => [x.q.qid, x.unit!])))
}

/** Marks a question that took the place of one that is not asked any more. */
const SWAPPED = '*'

/**
 * A quiz from before the present rules, with its questions but for those that are not asked any more (free for a reader
 * of Chinese, the 200th verb with する, the reading of a word it asks elsewhere). Each of those is asked as another
 * chosen type, a verb of the same source comes in its place, or it is left out. `unitOf`: the item of each slot, when
 * its id is not the item itself.
 */
function updatedDeck(old: QuizDeck, config: QuizConfig, content: QuizContent, seed: number, unitOf?: ReadonlyMap<string, string>): QuizDeck {
  const pool = cachedPool(config, content)
  const types = typesForMode(config.types, config.mode)
  const units = new Map(pool.sources.flatMap(({ source, units: us }) => us.map((unit) => [unit.key, { unit, source }] as const)))
  const slots = allSlots(old)
  const itemOf = (s: Slot) => unitOf?.get(s.id) ?? s.id
  const inQuiz = new Set(slots.map(itemOf))
  const asked = readingsApart([...units.values()].map((x) => x.unit).filter((u) => inQuiz.has(u.key)), new Set(types), (key) => mulberry32(mix(seed, 'word', key)))
  // Words whose reading a question asks: another question on one of them is one too many.
  const read = new Set<string>()
  const wordRead = (s: Slot, unit: Unit): string | undefined => {
    if (s.type === 'kanjiReading' || s.type === 'typedReading') if (!unit.key.includes('-k-')) return unit.reads?.()[0]
    if (!unit.key.includes('-k-') || (s.type !== 'kanjiReading' && s.type !== 'kanji')) return undefined
    const key = old.find(s.id, s.type)?.q.key
    return key?.startsWith('kr:') ? (content.under ?? content.words).get(key.slice(3))?.word : undefined
  }
  // Asked in another way now: spellings with the Taiwan form, false friends with their Chinese meaning, odd ones in kana.
  const remade = (s: Slot, unit: Unit): boolean => {
    if (content.reader !== 'chinese') return false
    if (s.type === 'odd' || s.type === 'kanjiWriting') return true
    if (s.type === 'meaning') return unit.prefer === 'meaning'
    return s.type === 'kanji' && /^k[mfw]:/.test(old.find(s.id, s.type)?.q.key ?? '')
  }
  // The words' own questions first: they stay.
  for (const s of slots) if (itemOf(s).includes('-v-') && units.has(itemOf(s))) for (const w of [wordRead(s, units.get(itemOf(s))!.unit)]) if (w) read.add(w)
  const spare = new Map<string, Unit[]>()
  const nextOf = (source: string): Unit | undefined => {
    let list = spare.get(source)
    if (!list) {
      const us = pool.sources.find((x) => x.source === source)?.units ?? []
      const at = new Map(us.map((u) => [u, mix(seed, 'spare', u.key)]))
      spare.set(source, (list = us.filter((u) => !inQuiz.has(u.key)).sort((a, b) => at.get(a)! - at.get(b)!)))
    }
    return list.shift()
  }
  const swapped = new Map<string, { slot: Slot; make: () => QuizQuestion | undefined }>()
  /** Where each question of the old quiz is now: itself, another, or nowhere. */
  const now = new Map<string, Slot | undefined>()
  const swap = (s: Slot, unit: Unit, type: QType) => {
    const slot: Slot = { id: `${s.id}${SWAPPED}`, source: s.source, type }
    const make = () => {
      const q = unit.make(type, mulberry32(mix(seed, 'q', slot.id)), asked.get(unit.key))
      return q && { q: { ...q, qid: `cq-${slot.id}-${type}` }, source: s.source, type, unit: unit.key }
    }
    swapped.set(slot.id, { slot, make })
    now.set(s.id, slot)
  }
  for (const s of slots) {
    const unit = units.get(itemOf(s))?.unit
    const ok = !!unit && makeable(unit, s.type)
    const word = ok && unit.key.includes('-k-') ? wordRead(s, unit) : undefined
    if (ok && !(word && read.has(word)) && !remade(s, unit)) {
      if (word) read.add(word)
      now.set(s.id, s)
      continue
    }
    if (unit) {
      const other = [...(unit.prefer ? [unit.prefer] : []), ...(ok ? [s.type] : []), ...shuffle(types, mulberry32(mix(seed, 'swap', s.id)))].find((t) => types.includes(t) && makeable(unit, t))
      if (other) swap(s, unit, other)
      else now.set(s.id, undefined)
      continue
    }
    // A verb that is not one of the few any more.
    const next = s.source.startsWith('conj:') ? nextOf(s.source) : undefined
    const type = next && (makeable(next, s.type) ? s.type : types.find((t) => makeable(next, t)))
    if (next && type) swap(s, next, type)
    else now.set(s.id, undefined)
  }
  if (!swapped.size && [...now.values()].every((x) => x)) return old

  const deckOf = (list: readonly Slot[]): QuizDeck => {
    const find: QuizDeck['find'] = (id, type) => {
      const x = swapped.get(id)
      return x ? (x.slot.type === type ? x.make() : undefined) : old.find(id, type)
    }
    return {
      total: list.length,
      available: list.length,
      slot: (i) => list[i],
      at: (i) => list[i] && find(list[i].id, list[i].type),
      find,
      fingerprint: () => fnv(`${list.map((s) => `${s.source}|${s.id}|${s.type}`).join('\n')}\n${quizFingerprint(list.slice(0, CHUNK).flatMap((s) => find(s.id, s.type) ?? []))}`).toString(36),
      now: (id) => (now.has(id) ? now.get(id) : swapped.get(id)?.slot),
      keeping: (answered) => {
        const done = new Set(answered.map((x) => x.id))
        return deckOf(slots.flatMap((s) => (done.has(s.id) ? s : (now.get(s.id) ?? []))))
      },
    }
  }
  return deckOf(slots.flatMap((s) => now.get(s.id) ?? []))
}

/** Some of a quiz's questions, in this order (those that were wrong). Ones the lessons no longer have are left out. */
export function pickDeck(deck: QuizDeck, picked: readonly Slot[], answered: Answered = []): QuizDeck {
  const done = new Set(answered.map((x) => x.id))
  const slots = picked.flatMap((s) => (deck.now && !done.has(s.id) ? (deck.now(s.id) ?? []) : s)).filter((s) => deck.find(s.id, s.type))
  return { ...deck, keeping: undefined, total: slots.length, available: slots.length, slot: (i) => slots[i], at: (i) => slots[i] && deck.find(slots[i].id, slots[i].type) }
}

/** Every slot of a quiz. */
export function allSlots(deck: QuizDeck): Slot[] {
  return Array.from({ length: deck.total }, (_, i) => deck.slot(i)!)
}

/**
 * A quiz picked up again: first the questions that were answered, then the rest. Usually that is the quiz as it is;
 * after an update of the lessons its order may differ, and then nothing answered is asked twice.
 * `kept` says which of the answers still have their question. With `over` everything was answered already: nothing is
 * added to it, also when the lessons have more by now.
 */
export function resumeDeck(deck: QuizDeck, done: readonly Pick<Slot, 'id' | 'type'>[], over = false): { deck: QuizDeck; kept: boolean[] } {
  if (!over && done.every((d, i) => deck.slot(i)?.id === d.id && deck.slot(i)?.type === d.type)) return { deck, kept: done.map(() => true) }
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
  const total = over && list.length ? list.length : Math.max(asked.size, deck.total)
  const cut = (i: number) => (i >= total ? undefined : slot(i))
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
  mistake: 35,
  similar: 30,
  usage: 45,
  partner: 20,
  sameKanji: 20,
  life: 30,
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
