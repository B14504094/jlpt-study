/** What a review step of the path asks besides the steps since the last one: due cards before others, and the level below. */
import { goneIds, vocabLessonName } from '../data/index.ts'
import { loadItems } from '../data/items.ts'
import { loadOptions } from '../data/options.ts'
import type { Level } from '../data/schema.ts'
import { sourceKey, type QuizContent, type SourceKind } from '../lib/customQuiz.ts'
import { quizOptionItems } from '../lib/optionScope.ts'
import { belowOrder, belowShare, levelBelow } from '../lib/levelBelow.ts'
import type { ReviewMix } from '../lib/quizDeck.ts'
import { readResume, writeResume } from '../lib/resume.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { byNeed, dayNumber, dueIds } from '../lib/srs.ts'
import { loadPlace } from '../store/movedPath.ts'
import { useOpened } from '../store/opened.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'
import { watchSteps } from '../store/watchSteps.ts'

/** What was chosen, kept for a reload: the cards change with every answer, and the review must stay the same. */
interface Picks {
  first: string[]
  below: string[]
  /** What the exercises before it began with. (Not in a choice that an older version kept: it stays in its order.) */
  starts?: string[]
}
const isPicks = (x: unknown): x is Picks =>
  !!x && typeof x === 'object' && (['first', 'below', 'starts'] as const).every((k) => (k === 'starts' && (x as Picks)[k] === undefined) || (Array.isArray((x as Picks)[k]) && (x as Picks)[k]!.every((id) => typeof id === 'string')))

/** A review or a checkpoint does not wait longer than this for the level below. (Without a connection, saved files are there at once.) */
const patience = () => (navigator.onLine ? 4000 : 1500)
/** What `load` gives, or nothing when it fails or takes too long: the questions of the level below are only a part. */
export const inTime = <T>(load: () => Promise<T | undefined>): Promise<T | undefined> =>
  Promise.race([load().catch(() => undefined), new Promise<undefined>((done) => setTimeout(done, patience()))])
/** Items to choose from for every question: some have none of the kinds that are switched on. */
const SPARE = 2

/** The due cards of every level, the most needed first. */
export function dueFirst(): string[] {
  const { cards } = useProgress.getState()
  const today = dayNumber()
  return byNeed(cards, dueIds(cards, today, goneIds(useSettings.getState().reader)), today, mulberry32(randomSeed()))
}

const kindOf = (id: string): SourceKind => (id.includes('-v-') ? 'vocab' : id.includes('-g-') ? 'grammar' : 'kanji')

/**
 * For a review of `count` questions. `key` and `sessionKey`: where the choice and the running review are kept in this tab.
 * A review that an update interrupted (it is kept, the choice is not) goes on as it was.
 */
export async function loadReviewMix(level: Level, count: number, key: string, sessionKey: string): Promise<ReviewMix> {
  const saved = readResume<unknown>(key)
  const picks = isPicks(saved) ? saved : readResume(sessionKey) !== undefined ? { first: [], below: [] } : undefined
  const first = picks?.first ?? dueFirst()
  const starts = picks ? picks.starts : useOpened.getState().starts
  const from = levelBelow(level)
  const wanted = belowShare(count)
  const load = async (): Promise<ReviewMix['below']> => {
    if (!from || (picks && !picks.below.length)) return undefined
    const outline = await loadPlace(from)
    // What is finished there is noticed now: a wrong answer does not open it again.
    watchSteps(outline)
    const { cards, mistakes } = useProgress.getState()
    const { reader } = useSettings.getState()
    const ids =
      picks?.below ??
      belowOrder(outline, { cards, mistakes, reader, gone: goneIds(reader), apart: (lesson) => !!vocabLessonName(from, lesson), today: dayNumber() }, mulberry32(randomSeed())).slice(0, wanted * SPARE)
    if (!ids.length) return undefined
    const lessons = new Map([...outline.vocab, ...outline.grammar, ...outline.kanji].map((x) => [x.id, x.lesson]))
    // Only the lessons of these items (no strokes, no written questions of their lessons): it is a few small files.
    const items = await loadItems(ids, true)
    const content: QuizContent = { levels: items.byLevel, topics: new Map(), words: items.vocab, reader }
    await loadOptions(quizOptionItems({ sources: ['due'], lists: { due: ids } }, content))
    return { ids, content, level: from, count: wanted, sourceOf: (id) => sourceKey({ kind: kindOf(id), level: from, id: String(lessons.get(id)) }) }
  }
  // Without it (no connection, a slow one) the review asks about its own steps only.
  const below = await inTime(load)
  const mix = { first, below, starts }
  writeResume(key, { first, below: [...(below?.ids ?? [])], starts } satisfies Picks)
  return mix
}

/** The content of the review and of the level below together: for the explanations and the cards of what was missed. */
export function joined(own: QuizContent, below: QuizContent | undefined): QuizContent {
  if (!below) return own
  return {
    ...own,
    levels: new Map([...below.levels, ...own.levels]),
    words: new Map([...below.words, ...own.words]),
    points: [...(own.points ?? []), ...(below.points ?? [])],
    under: new Map([...(below.under ?? []), ...(own.under ?? [])]),
    parts: own.parts ?? below.parts,
    strokes: own.strokes || below.strokes ? { ...below.strokes, ...own.strokes } : undefined,
  }
}
