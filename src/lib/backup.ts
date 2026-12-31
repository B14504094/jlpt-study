/** Export / import of a learner's progress as a JSON file. */
import { z } from 'zod'
import { migrateMovedIds, migrateProgress } from '../data/movedIds.ts'
import { LEVELS } from '../data/schema.ts'
import { useAsked } from '../store/asked.ts'
import { cleanDrill, useDrill, type DrillSettings } from '../store/drill.ts'
import type { ProgressState } from '../store/progress.ts'
import type { SettingsState } from '../store/settings.ts'
import type { AskedMap } from './asked.ts'
import { CITIES } from './exams.ts'
import type { TextMap } from './seenTexts.ts'
import { MIN_EASE, ROUND_SIZES, dayNumber } from './srs.ts'

const levelSchema = z.enum(LEVELS)
const cardSchema = z.object({
  // No upper bound on the ease: srs.ts never caps it, and every Easy answer adds 0.1 (26 of them pass 5).
  // The other bounds are the ones srs.ts keeps: ease at least 1.3, whole-day intervals up to 100 years.
  ef: z.number().min(MIN_EASE),
  iv: z.number().int().min(0).max(36500),
  reps: z.number().int().min(0),
  due: z.number().int().min(0).refine((d) => d <= dayNumber() + 36500, 'due date more than 100 years away'),
  lapses: z.number().int().min(0),
})

export const ExportSchema = z.object({
  app: z.literal('jlpt-study'),
  // Version 2: made after the N5 Sentence basics split; version 3: after the conjugation lessons and review
  // steps were added; version 4: after the long topics were split; version 5: after the kanji no
  // word uses left the numbered lessons; version 6: with the level studied last; version 7: after chapters changed their
  // places on the path; version 8: after new chapters joined it; versions 9 and 10: after new grammar points. Older
  // files are converted on import.
  version: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(6), z.literal(7), z.literal(8), z.literal(9), z.literal(10)]),
  exportedAt: z.string(),
  settings: z
    .object({
      lang: z.enum(['en', 'zh-Hant']).nullable(),
      showBoth: z.boolean(),
      furigana: z.enum(['always', 'hidden', 'tap', 'unlearned']),
      romaji: z.boolean(),
      theme: z.enum(['system', 'light', 'dark']),
      unlockAll: z.boolean(),
      timer: z.boolean(),
      listenRate: z.enum(['0.7', '0.85', '1']),
      playRate: z.enum(['0.7', '0.85', '1']).optional().catch(undefined),
      // Question kinds switched off (practiceTypes.ts); added with the mixed question types.
      offTypes: z.array(z.string().max(20)).max(40),
      // Only the exam's question types, or all (practiceTypes.ts effectiveOff); added with the JLPT-only choice.
      typeScope: z.enum(['all', 'jlpt']),
      kinds: z.number().int().min(1),
      // Reads Chinese characters (lib/readerPath.ts); added with the two learner profiles.
      reader: z.enum(['chinese', 'other']),
      // The line on Home about when a level is finished, and the city of the exam; added with the estimate.
      estimate: z.boolean(),
      examCity: z.enum(CITIES),
      // Cards in the daily round of reviews; added with it.
      roundSize: z.enum(ROUND_SIZES),
    })
    .partial()
    .optional(),
  // The conjugation drill's choices; older exports do not have them.
  drill: z
    .object({
      levels: z.array(z.string()),
      verbForms: z.array(z.string()),
      adjForms: z.array(z.string()),
      kinds: z.array(z.string()),
      size: z.number(),
      allVerbs: z.boolean(),
    })
    .partial()
    .optional(),
  // Which questions were asked, when and how it went (lib/asked.ts); older exports do not have it.
  asked: z.record(z.string(), z.number()).optional(),
  // Which reading texts and recordings were met, and when (lib/seenTexts.ts); older exports do not have it.
  texts: z.record(z.string(), z.number()).optional(),
  progress: z.object({
    cards: z.record(z.string(), cardSchema),
    // `t` (the kind of question it was missed in) was added with the mixed question types.
    mistakes: z.record(z.string(), z.object({ n: z.number().int().min(1), at: z.number(), t: z.string().max(20).optional() })),
    days: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.number().int().min(0)),
    checkpoints: z.partialRecord(
      levelSchema,
      z.object({ best: z.number().min(0).max(100), passed: z.boolean(), attempts: z.number().int().min(0), at: z.number() }),
    ),
    unlocked: z.array(levelSchema),
    // Added with the conjugation drill; older exports do not have it.
    conj: z.record(z.string(), z.object({ right: z.number().int().min(0), wrong: z.number().int().min(0) })).default({}),
    // Added with the study path; older exports do not have it.
    done: z.record(z.string(), z.object({ at: z.number(), score: z.number().min(0).max(100).optional() })).default({}),
    // Skipped study-path steps; older exports do not have them.
    skipped: z.record(z.string(), z.number()).default({}),
    // Best speed-round scores; older exports do not have them.
    speed: z.record(z.string(), z.number().int().min(0)).default({}),
    // The level studied last; not there before the first lesson.
    last: levelSchema.optional(),
    // The day each study-path step was first finished (lib/stepDays.ts); older exports do not have it.
    stepDays: z.record(z.string(), z.string().regex(/^(\d{4}-\d{2}-\d{2}|-)?$/)).optional(),
    // The daily round of reviews (lib/srs.ts); older exports do not have it.
    round: z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), n: z.number().int().min(0), done: z.boolean().optional() }).optional(),
  }),
})
export type ExportFile = z.infer<typeof ExportSchema>

export function buildExport(progress: ProgressState, settings: SettingsState, now = new Date(), drill?: DrillSettings, asked?: AskedMap, texts?: TextMap): ExportFile {
  return {
    app: 'jlpt-study',
    version: 10,
    exportedAt: now.toISOString(),
    settings: { ...settings },
    ...(drill ? { drill: { ...drill } } : {}),
    ...(asked && Object.keys(asked).length ? { asked: { ...asked } } : {}),
    ...(texts && Object.keys(texts).length ? { texts: { ...texts } } : {}),
    progress: {
      cards: progress.cards,
      mistakes: progress.mistakes,
      days: progress.days,
      checkpoints: progress.checkpoints,
      unlocked: progress.unlocked,
      conj: progress.conj ?? {},
      done: progress.done ?? {},
      skipped: progress.skipped ?? {},
      speed: progress.speed ?? {},
      ...(progress.last && { last: progress.last }),
      ...(progress.stepDays && { stepDays: progress.stepDays }),
      ...(progress.round && { round: progress.round }),
    },
  }
}

/** Parse an export file. Returns undefined when the text is not a valid export. */
export function parseExport(textIn: string): ExportFile | undefined {
  try {
    const r = ExportSchema.safeParse(JSON.parse(textIn))
    // A backup made before an item moved level may hold its old id.
    if (!r.success) return undefined
    const progress = migrateMovedIds(r.data.progress)
    return { ...r.data, progress: migrateProgress(progress, r.data.version) }
  } catch {
    return undefined
  }
}

/** Save the progress and settings as a JSON file download. */
export function downloadExport(progress: ProgressState, settings: SettingsState, fileDay: string) {
  downloadJson(buildExport(progress, settings, new Date(), cleanDrill(useDrill.getState()), useAsked.getState().map, useAsked.getState().texts), `jlpt-study-progress-${fileDay}.json`)
}

/** Save some data as a JSON file download. */
export function downloadJson(data: unknown, name: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  // Safari and some Firefox versions start the download after the click returns: keep the URL a while.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
