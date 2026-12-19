/**
 * Two learner profiles share one study path (content/path/<level>.json):
 *
 * - `other` (cannot read Chinese characters): the path as written, every kanji lesson a step of its own.
 * - `chinese` (reads Traditional Chinese): a kanji the same as in Chinese (no tags) has no step. Its readings are
 *   in the vocabulary lesson whose words use it first (lib/foldedKanji.ts). Only the kanji that differ from Chinese
 *   keep steps: a run of kanji lessons (a lesson marked `readWith: n` goes with lesson n, at lesson n's place, so
 *   later and never earlier) is one step with the tagged kanji of those lessons. Steps marked `reader: 'chinese'`
 *   (the Mandarin → on'yomi aid) are only on this path. `npm run validate` checks taught-before-use on both paths.
 *
 * Progress is the same for both: a kanji step is finished when its kanji are learned, whichever path shows it.
 */
import type { Kanji, PathFile, PathStep } from '../data/schema.ts'

export type Reader = 'chinese' | 'other'

/**
 * How a kanji differs from Chinese; any number of them apply, and a kanji with none is the same as in Chinese.
 * `formDiffers`: Taiwan writes it otherwise (気, 氣). `japanOnly`: made in Japan, not a Chinese character (込).
 * `meaningDiffers`: the kanji or its common words mean something else (走), or Chinese no longer uses it.
 */
export const KANJI_TAGS = ['formDiffers', 'japanOnly', 'meaningDiffers'] as const
export type KanjiTag = (typeof KANJI_TAGS)[number]

type Tagged = { tags?: readonly KanjiTag[] }

/** It differs from Chinese in some way: it has its own kanji step on the path of readers of Chinese. */
export const differs = (k: Tagged) => !!k.tags?.length
/** Only the readings are new to a reader of Chinese. */
export const readingsOnly = (k: Tagged, reader: Reader) => reader === 'chinese' && !differs(k)
/** Meaning and drills on it are left out: the same as in Chinese, perhaps in another form. */
export const meaningKnown = (k: Tagged, reader: Reader) => reader === 'chinese' && !k.tags?.some((t) => t !== 'formDiffers')

/**
 * For a kanji whose meaning or words mislead (八百屋, 一番): its words that do not mean what they seem to, false
 * friends first. A word that means the same in Chinese is none of them.
 */
export function wordsToWatch<V extends { zh?: 'same' | 'false' }>(k: Tagged, words: readonly V[], max = 2): V[] {
  if (!k.tags?.includes('meaningDiffers')) return []
  return [...words.filter((v) => v.zh === 'false'), ...words.filter((v) => !v.zh)].slice(0, max)
}

type KanjiStep = Extract<PathStep, { kind: 'kanji' }>

/** The lessons a kanji step covers. */
export function kanjiLessons(step: Pick<KanjiStep, 'lesson' | 'to'>): number[] {
  const to = step.to ?? step.lesson
  return Array.from({ length: to - step.lesson + 1 }, (_, i) => step.lesson + i)
}

/** The kanji a step teaches: every kanji of its lessons, or for readers of Chinese (`read`) those that differ. */
export function stepKanji<K extends Tagged & { lesson: number }>(step: Pick<KanjiStep, 'lesson' | 'to' | 'read'>, kanji: readonly K[]): K[] {
  const lessons = kanjiLessons(step)
  return kanji.filter((k) => lessons.includes(k.lesson) && (!step.read || differs(k)))
}

/** The path a learner sees. */
export function readerPath(path: PathFile, reader: Reader): PathFile {
  if (reader !== 'chinese') {
    const keep = (s: PathStep) => !(s.kind === 'topic' && s.reader === 'chinese')
    const strip = (s: PathStep): PathStep => (s.kind === 'kanji' && s.readWith ? { kind: 'kanji', lesson: s.lesson } : s)
    return { ...path, stages: path.stages.map((st) => ({ ...st, steps: st.steps.filter(keep).map(strip) })) }
  }
  // Lessons carried to a later step, by the lesson they are carried to.
  const carried = new Map<number, number[]>()
  for (const st of path.stages)
    for (const s of st.steps) if (s.kind === 'kanji' && s.readWith) carried.set(s.readWith, [...(carried.get(s.readWith) ?? []), s.lesson])
  const merged = (lesson: number): number[] => [...(carried.get(lesson) ?? []).flatMap(merged), lesson]
  let set = 0
  const stages = path.stages
    .map((st) => ({
      ...st,
      steps: st.steps.flatMap((s): PathStep[] => {
        if (s.kind !== 'kanji') return [s]
        if (s.readWith) return []
        const lessons = merged(s.lesson).sort((a, b) => a - b)
        return [{ kind: 'kanji', lesson: lessons[0], to: lessons.at(-1)!, read: true, set: ++set }]
      }),
    }))
    .filter((st) => st.steps.length > 0)
  return { ...path, stages }
}

/** Steps on each profile's path. */
export function stepCounts(path: PathFile): Record<Reader, number> {
  const count = (p: PathFile) => p.stages.reduce((n, s) => n + s.steps.length, 0)
  return { other: count(readerPath(path, 'other')), chinese: count(readerPath(path, 'chinese')) }
}

/**
 * Problems of the path of readers of Chinese: each `readWith` mark must point to the next lesson, later on the path,
 * and each step must have kanji that differ from Chinese (and every such kanji a step).
 */
export function readWithProblems(path: PathFile, kanji: readonly Pick<Kanji, 'char' | 'lesson' | 'tags'>[]): string[] {
  const steps = path.stages.flatMap((s) => s.steps)
  const at = new Map(steps.flatMap((s, i) => (s.kind === 'kanji' ? [[s.lesson, i] as const] : [])))
  const out: string[] = []
  for (const [i, s] of steps.entries()) {
    if (s.kind !== 'kanji') continue
    if (s.to || s.read || s.set) out.push(`${path.level} kanji ${s.lesson}: "to", "read" and "set" are only set on the derived path`)
    if (!s.readWith) continue
    const j = at.get(s.readWith)
    if (j === undefined || j <= i) out.push(`${path.level} kanji ${s.lesson}: readWith ${s.readWith} must be a later kanji step`)
    else if (s.readWith !== s.lesson + 1) out.push(`${path.level} kanji ${s.lesson}: readWith must be the next lesson (${s.lesson + 1}), so a step holds lessons that follow on`)
  }
  const taught = new Map<string, number>()
  for (const s of readerPath(path, 'chinese').stages.flatMap((x) => x.steps)) {
    if (s.kind !== 'kanji') continue
    const own = stepKanji(s, kanji)
    if (!own.length) out.push(`${path.level} kanji ${s.lesson}–${s.to}: no kanji that differs from Chinese, so no step for readers of Chinese (npm run data:reader-path)`)
    if (kanjiLessons(s).length > MAX_MERGED) out.push(`${path.level} kanji ${s.lesson}–${s.to}: more than ${MAX_MERGED} lessons in one step`)
    for (const k of own) taught.set(k.char, (taught.get(k.char) ?? 0) + 1)
  }
  for (const k of kanji) if (differs(k) && taught.get(k.char) !== 1) out.push(`${path.level} kanji ${k.char}: in ${taught.get(k.char) ?? 0} steps of readers of Chinese, expected 1`)
  return out
}

/** At most this many kanji lessons behind one step of readers of Chinese. */
export const MAX_MERGED = 8
