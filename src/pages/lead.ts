/** Three due cards of other lessons for a lesson's practice, each in a question to choose from. */
import { goneIds, loadOutline } from '../data/index.ts'
import { loadItems, type ItemData } from '../data/items.ts'
import { loadOptions } from '../data/options.ts'
import type { PracticeStep } from '../data/practiceContent.ts'
import type { Level } from '../data/schema.ts'
import { memoryOf } from '../lib/asked.ts'
import { mistakeOptionItems } from '../lib/optionScope.ts'
import { cardsForLesson } from '../lib/opening.ts'
import { LEAD_MAX, leadQuestion } from '../lib/practiceSession.ts'
import { typePrefs } from '../lib/practiceTypes.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { dayNumber, dueIds } from '../lib/srs.ts'
import type { Question } from '../lib/types.ts'
import { useAsked } from '../store/asked.ts'
import { shownToday } from '../store/opened.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'
import { lookupOf } from './common.tsx'

export interface Lead {
  questions: Question[]
  /** The cards asked about. */
  ids: string[]
  all: ItemData
}

/** A lesson does not wait longer than this for cards of other lessons. */
const PATIENCE_MS = 3000
/** Words, grammar, kanji and verb forms: not the questions of topics (their files are large) and not numbers by ear. */
const CARD = /^n[1-5]-[vgk]-/

/**
 * Nothing when nothing is due that no lesson showed today, or when the lessons of the cards do not load (offline, a slow
 * connection): the lesson itself never waits for them. `ids`: those of a session that goes on after a reload.
 */
export function loadLead(level: Level, { kind, lesson, to = lesson }: PracticeStep, voice: boolean, ids?: readonly string[]): Promise<Lead | undefined> {
  const load = async (): Promise<Lead | undefined> => {
    const { cards } = useProgress.getState()
    const { offTypes, typeScope, reader } = useSettings.getState()
    const rng = mulberry32(randomSeed())
    const today = dayNumber()
    let due = ids ? [...ids] : dueIds(cards, today, goneIds(reader)).filter((id) => CARD.test(id))
    if (!due.length) return undefined
    const outline = await loadOutline(level)
    const own = new Set(outline[kind].filter((x) => x.lesson >= lesson && x.lesson <= to).map((x) => x.id))
    if (!ids) due = cardsForLesson(cards, due, own, shownToday(), today, rng)
    const opts = { prefs: typePrefs(offTypes, {}, voice, typeScope), reader, memory: memoryOf(useAsked.getState().map) }
    // A card may have no question to choose from (a word with nothing to mix it up with): then the next ones.
    for (let i = 0; i < 2 * LEAD_MAX && due.length > i; i += LEAD_MAX) {
      const some = due.slice(0, i + LEAD_MAX)
      const all = await loadItems(some, true)
      await loadOptions(mistakeOptionItems(some, all))
      const lookup = lookupOf(all)
      const questions = some.flatMap((id) => leadQuestion(id, lookup, opts, rng) ?? []).slice(0, LEAD_MAX)
      if (questions.length === LEAD_MAX || due.length <= some.length || i) return { questions, ids: some, all }
    }
    return undefined
  }
  return Promise.race([load().catch(() => undefined), new Promise<undefined>((done) => setTimeout(done, PATIENCE_MS))])
}
