import { describe, expect, it } from 'vitest'
import { compare } from '../scripts/lib/memoryModel.ts'
import type { GrammarPoint, VocabItem } from '../src/data/schema.ts'
import { buildExport, parseExport } from '../src/lib/backup.ts'
import { LEAD_MAX, leadQuestion } from '../src/lib/practiceSession.ts'
import { typePrefs } from '../src/lib/practiceTypes.ts'
import type { ItemLookup } from '../src/lib/questions.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { dayKey, dayNumber, type Card } from '../src/lib/srs.ts'
import { EMPTY_PROGRESS, pickProgress, useProgress } from '../src/store/progress.ts'
import { DEFAULT_SETTINGS, mergeSaved, pickSettings } from '../src/store/settings.ts'
import { levelFiles } from './helpers.ts'

describe('the 90 days', () => {
  it('more is remembered than with the reviews before: 21 new cards, one round and three lessons a day', () => {
    const { before, repeats, now, cards } = compare({ days: 90, lessons: 3, perLesson: 7 }, 3)
    expect(cards).toBe(1890)
    expect(now - before, `${before} → ${now}`).toBeGreaterThan(0.05)
    // A card once a day in the lessons, not in every one of them until it is known, costs nothing.
    expect(Math.abs(now - repeats), `${repeats} → ${now}`).toBeLessThan(0.005)
  })
  it('someone who learns less a day does not lose by it', () => {
    const { before, now } = compare({ days: 90, lessons: 1, perLesson: 7 }, 3)
    expect(now, `${before} → ${now}`).toBeGreaterThan(before - 0.005)
  })
})

describe('the daily round in the saved progress', () => {
  const due = (n: number): Card => ({ ef: 2.5, iv: 1, reps: 1, due: dayNumber() - n, lapses: 0 })
  it('is counted by its answers and ended by its end; other answers do not count', () => {
    useProgress.getState().replace({ ...EMPTY_PROGRESS, cards: { 'n5-v-0001': due(1), 'n5-v-0002': due(1), 'n5-v-0003': due(1) } })
    const s = useProgress.getState()
    s.answer(['n5-v-0001'], 4)
    expect(useProgress.getState().round).toBeUndefined()
    s.answer(['n5-v-0002'], 4, { round: true })
    s.answer(['n5-v-0003'], 1, { round: true })
    expect(useProgress.getState().round).toEqual({ day: dayKey(), n: 2 })
    s.finishRound()
    expect(useProgress.getState().round).toEqual({ day: dayKey(), n: 2, done: true })
    // Yesterday's is over.
    useProgress.setState({ round: { day: '2026-01-01', n: 20, done: true } })
    s.answer(['n5-v-0001'], 4, { round: true })
    expect(useProgress.getState().round).toEqual({ day: dayKey(), n: 1 })
    expect(Object.keys(useProgress.getState().cards)).toHaveLength(3)
    expect(Object.keys(useProgress.getState().mistakes)).toEqual(['n5-v-0003'])
  })
  it('travels with an export; an older file and an older save have none', () => {
    const progress = { ...EMPTY_PROGRESS, cards: { 'n5-v-0001': due(3) }, round: { day: '2026-12-28', n: 7 } }
    const file = parseExport(JSON.stringify(buildExport(progress, { ...DEFAULT_SETTINGS, roundSize: '40' })))!
    expect(file.progress.round).toEqual({ day: '2026-12-28', n: 7 })
    expect(file.settings?.roundSize).toBe('40')
    const { round: _, ...older } = JSON.parse(JSON.stringify(buildExport({ ...progress, round: undefined }, DEFAULT_SETTINGS))) as { round?: unknown; settings: { roundSize?: string } }
    delete older.settings.roundSize
    expect(parseExport(JSON.stringify(older))!.progress.round).toBeUndefined()
    expect(pickProgress({ ...progress, round: undefined }).round).toBeUndefined()
  })
  it('its size is 20 unless another was chosen', () => {
    expect(mergeSaved({ lang: 'en' }, DEFAULT_SETTINGS).roundSize).toBe('20')
    expect(mergeSaved({ lang: 'en', roundSize: '30' }, DEFAULT_SETTINGS).roundSize).toBe('30')
    expect(mergeSaved({ lang: 'en', roundSize: 500 }, DEFAULT_SETTINGS).roundSize).toBe('20')
    expect(pickSettings({ ...DEFAULT_SETTINGS, roundSize: '40' }).roundSize).toBe('40')
  })
})

describe('three due cards in a lesson', () => {
  const { vocab, grammar } = levelFiles('N5')
  const lookup: ItemLookup = { vocab: new Map(vocab.map((v: VocabItem) => [v.id, v])), grammar: new Map(grammar.map((p: GrammarPoint) => [p.id, p])) }
  const ids = [...vocab.map((v) => v.id), ...grammar.map((p) => p.id)]
  for (const reader of ['other', 'chinese'] as const)
    for (const [name, prefs] of [['all types', typePrefs([], {}, true)], ['without a voice', typePrefs([], {}, false)], ['only the exam’s types', typePrefs([], {}, false, 'jlpt')]] as const)
      it(`every one is a question to choose from, with its label (${reader}, ${name})`, () => {
        const rng = mulberry32(3)
        let none = 0
        for (const id of ids) {
          const q = leadQuestion(id, lookup, { prefs, reader }, rng)
          if (!q) none++
          else {
            expect(q.kind, id).toBe('mc')
            expect(q.label).toBe('review')
            expect(q.itemIds).toEqual([id])
            if (!prefs.voice) expect((q as { audio?: string; variant: string }).variant).not.toBe('vocabListen')
          }
        }
        // (Then the next card is taken: src/pages/lead.ts.)
        expect(none / ids.length).toBeLessThan(0.2)
      })
  it('there are three of them', () => expect(LEAD_MAX).toBe(3))
})
