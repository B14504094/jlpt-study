/**
 * Kanji the learner has learned in a kanji lesson, for the "new kanji only" furigana setting: readings
 * show over the other kanji. One subscriber (KnownKanjiSync, in the layout) keeps the set current.
 */
import { useEffect } from 'react'
import { create } from 'zustand'
import { levelOfId, loadOutline } from '../data/index.ts'
import { KANJI_RE } from '../lib/furigana.ts'
import { isLearned } from '../lib/srs.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'

/** null until loaded (every reading shows meanwhile). */
export const useKnownKanji = create<{ chars: ReadonlySet<string> | null }>(() => ({ chars: null }))

/** Learned kanji card ids, sorted and joined: changes only when a kanji is learned or forgotten. */
export function learnedKanjiKey(cards: Readonly<Record<string, { reps: number; iv: number } | undefined>>): string {
  return Object.keys(cards)
    .filter((id) => /^n[1-5]-k-\d+$/.test(id) && isLearned(cards[id] as never))
    .sort()
    .join(',')
}

export function KnownKanjiSync() {
  const mode = useSettings((s) => s.furigana)
  const key = useProgress((s) => (mode === 'unlearned' ? learnedKanjiKey(s.cards) : ''))
  useEffect(() => {
    if (mode !== 'unlearned') return
    let live = true
    const ids = key ? key.split(',') : []
    const levels = [...new Set(ids.map(levelOfId))]
    Promise.all(levels.map(loadOutline))
      .then((outlines) => {
        if (!live) return
        const charOf = new Map(outlines.flatMap((o) => o.kanji.map((k) => [k.id, k.char] as const)))
        useKnownKanji.setState({ chars: new Set(ids.flatMap((id) => charOf.get(id) ?? [])) })
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [mode, key])
  return null
}

/** Whether a reading is shown over `base` in "new kanji only" mode: unless every kanji in it is known. */
export function needsReading(base: string, known: ReadonlySet<string> | null): boolean {
  if (!known) return true
  const kanji = [...base].filter((c) => KANJI_RE.test(c))
  return kanji.length === 0 || !kanji.every((c) => known.has(c))
}
