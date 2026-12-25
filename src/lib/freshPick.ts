/**
 * Which questions a round of a lesson asks: all that the lesson can ask are laid out, and the round takes those the
 * learner has not been asked, then those asked longest ago, within the limits of the mix (lib/practiceMix.ts).
 *
 * Among the new ones: a word or grammar point comes back in another way, harder after a right answer (what it means, in a
 * sentence, which word goes with it, typing or building it), soon after a wrong one; and a sentence of the last two
 * rounds waits while there are others.
 */
import { freshness, pairKey, recentSince, type Memory } from './asked.ts'
import { mixOf, signature, type MixGroup } from './practiceMix.ts'
import { practiceType, type PracticeType, type TypePrefs } from './practiceTypes.ts'
import type { Rng } from './rng.ts'
import type { Question } from './types.ts'

/** 1 what it means, 2 in a sentence, 3 used with others, 4 typed or built. */
const TIER: Partial<Record<PracticeType, 1 | 2 | 3 | 4>> = {
  meaning: 1,
  listen: 1,
  flash: 1,
  minimalPair: 1,
  pattern: 1,
  kanjiReading: 2,
  kanjiWriting: 2,
  context: 2,
  fill: 2,
  spot: 3,
  order: 3,
  odd: 3,
  synonym: 3,
  mistake: 3,
  similar: 3,
  usage: 3,
  partner: 3,
  sameKanji: 3,
  life: 3,
  typedReading: 4,
  dictation: 4,
  typedCloze: 4,
  build: 4,
  transform: 4,
}
export const tierOf = (t: PracticeType): number => TIER[t] ?? 2

/** One question a lesson can ask. */
export interface Candidate {
  q: Question
  /** The word or grammar point it is about (a rewritten verb is still about its grammar point). */
  item: string
  sig: string
  type: PracticeType
  group: MixGroup
  /** It asks for a reading in some way. */
  reading: boolean
  /** The sentence it is asked in, the same for every kind of question on it; none for a word alone. */
  sentence?: string
  /** The word whose reading it asks: once a round. */
  reads?: string
  /** How hard it is, where its kind does not say it. */
  tier?: number
}

export const candidate = (q: Question, item: string, more: Pick<Candidate, 'sentence' | 'reads' | 'tier'> = {}): Candidate => {
  const { group, reading } = mixOf(q)
  return { q, item, sig: signature(q), type: practiceType(q), group, reading, ...more }
}

export interface RoundRules {
  prefs?: TypePrefs
  /** Learned already (its card): others go first. */
  known?: ReadonlySet<string>
  /** Asked first about an item that was never asked. */
  first?: PracticeType
  /** How much more often a kind comes up. */
  weight?: (t: PracticeType) => number
}

const hard = (c: Candidate) => c.tier ?? tierOf(c.type)

interface Past {
  /** Newest question about it that was answered: how hard, and how it went. */
  round: number
  tier: number
  right: boolean
  /** How many of its questions were asked. */
  n: number
}

/** A round being put together. */
export class Round {
  readonly out: Candidate[] = []
  private readonly sigs = new Set<string>()
  private readonly items = new Map<string, number>()
  private readonly types = new Map<PracticeType, number>()
  private readonly sentences = new Set<string>()
  private readonly read = new Set<string>()
  private readonly past = new Map<string, Past>()
  /** Items whose every question was asked. */
  private readonly over = new Set<string>()
  /** When each sentence was last seen. */
  private readonly seenAt = new Map<string, number>()
  private readonly since: number
  private readonly noise = new Map<Candidate, number>()
  private readonly all: readonly Candidate[]
  private readonly memory: Memory
  private readonly rules: RoundRules

  constructor(all: readonly Candidate[], memory: Memory, rules: RoundRules, rng: Rng) {
    this.all = all
    this.memory = memory
    this.rules = rules
    this.since = recentSince(all.map((c) => c.sig), memory)
    const fresh = new Set<string>()
    for (const c of all) {
      this.noise.set(c, rng() * 120)
      const a = memory.of(c.sig)
      if (!a) {
        fresh.add(c.item)
        continue
      }
      if (c.sentence) this.seenAt.set(c.sentence, Math.max(a.round, this.seenAt.get(c.sentence) ?? 0))
      const p = this.past.get(c.item)
      const n = (p?.n ?? 0) + 1
      if (a.result === 'skipped') this.past.set(c.item, p ? { ...p, n } : { round: 0, tier: 0, right: true, n })
      else if (!p || a.round > p.round || (a.round === p.round && !(a.result === 'right') && p.right)) this.past.set(c.item, { round: a.round, tier: hard(c), right: a.result === 'right', n })
      else this.past.set(c.item, { ...p, n })
    }
    for (const c of all) if (!fresh.has(c.item)) this.over.add(c.item)
  }

  /** Never asked; or missed the last time, when there is no other question on it. */
  isFresh(c: Candidate): boolean {
    const a = this.memory.of(c.sig)
    return !a || (a.result === 'wrong' && this.over.has(c.item))
  }

  count(f: (c: Candidate) => boolean): number {
    return this.out.filter(f).length
  }

  private cost(c: Candidate): number {
    const { prefs, known, first, weight } = this.rules
    const past = this.past.get(c.item)
    const here = this.items.get(c.item) ?? 0
    // What comes next for this item: harder after a right answer, as hard after a wrong one.
    const want = !past ? 1 : past.right ? Math.min(4, past.tier + 1) : past.tier
    const w = (weight?.(c.type) ?? 1) * (prefs?.weights?.[c.type] ?? 1)
    return (
      this.noise.get(c)! +
      here * 300 +
      (c.sentence && this.sentences.has(c.sentence) ? 2000 : 0) +
      (c.sentence && this.since > 0 && (this.seenAt.get(c.sentence) ?? 0) >= this.since ? (past && !past.right ? 300 : 900) : 0) +
      (past && !past.right && !here ? -400 : 0) +
      Math.min(400, (past?.n ?? 0) * 40) +
      (!past && known?.has(c.item) ? 300 : 0) +
      (!past && !here && c.type === first ? -300 : 0) +
      Math.abs(hard(c) - want) * (past ? 60 : 15) +
      80 * Math.log(1 + (this.types.get(c.type) ?? 0)) -
      40 * Math.log(w)
    )
  }

  private readonly open = (c: Candidate, twice = false) => !this.sigs.has(c.sig) && !(c.reads && !twice && this.read.has(c.reads))

  /** Was the item missed the last time it was asked about? */
  missed(item: string): boolean {
    return this.past.get(item)?.right === false
  }

  add(c: Candidate): void {
    this.out.push(c)
    this.sigs.add(c.sig)
    this.items.set(c.item, (this.items.get(c.item) ?? 0) + 1)
    this.types.set(c.type, (this.types.get(c.type) ?? 0) + 1)
    if (c.sentence) this.sentences.add(c.sentence)
    if (c.reads) this.read.add(c.reads)
  }

  /** Up to `n` new questions among those `allowed` (asked again after each one). `twice`: also a second reading of one word. */
  take(n: number, allowed: (c: Candidate) => boolean, twice = false): void {
    for (let k = 0; k < n; k++) {
      let best: Candidate | undefined
      let least = Infinity
      for (const c of this.all) {
        if (!this.open(c, twice) || !this.isFresh(c) || !allowed(c)) continue
        const x = this.cost(c)
        if (x < least) [best, least] = [c, x]
      }
      if (!best) return
      this.add(best)
    }
  }

  /** Up to `n` that were asked before, those asked longest ago first. */
  again(n: number, allowed: (c: Candidate) => boolean): void {
    for (let k = 0; k < n; k++) {
      let best: Candidate | undefined
      let least = Infinity
      for (const c of this.all) {
        if (!this.open(c) || this.isFresh(c) || !allowed(c)) continue
        // Rounds are minutes: a later one outweighs everything else.
        const x = this.memory.of(c.sig)!.round * 10_000 + this.cost(c)
        if (x < least) [best, least] = [c, x]
      }
      if (!best) return
      this.add(best)
    }
  }
}

/** The game at the end of a round: of some draws the one whose pairs were not in the last ones. */
export function freshGame(draw: () => Question | undefined, memory: Memory): Question | undefined {
  const used = (q: Question) => q.itemIds.reduce((n, id) => n + freshness(pairKey(id), memory), 0) / q.itemIds.length + (freshness(signature(q), memory) ? 1e9 : 0)
  let best = draw()
  for (let i = 0; best && used(best) > 0 && i < 12; i++) {
    const q = draw()
    if (q && used(q) < used(best)) best = q
  }
  return best
}

/** Has every one of these been answered (a skipped question was not)? */
export const allAsked = (all: readonly Candidate[], memory: Memory): boolean => all.length > 0 && all.every((c) => ['right', 'wrong'].includes(memory.of(c.sig)?.result ?? ''))
