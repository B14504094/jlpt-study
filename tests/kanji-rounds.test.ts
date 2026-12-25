/**
 * Practising a kanji lesson again and again (lib/kanjiPractice.ts): new questions first, a missed kanji soon again, and
 * every word the learner knows with the kanji in it, each in all of its sentences. (That nothing is asked twice while the
 * lesson has a question left: tests/repeat-rate.test.ts, for every lesson.)
 */
import { describe, expect, it } from 'vitest'
import { LEVELS, type Level } from '../src/data/schema.ts'
import { askedSigs, memoryOf, withAsked, type AskedMap, type AskedResult } from '../src/lib/asked.ts'
import { reachedKanjiExtra } from '../src/lib/extra.ts'
import { buildKanjiPractice, kanjiCandidates, kanjiDone, kanjiRoundSize, type KanjiPracticeOptions } from '../src/lib/kanjiPractice.ts'
import { positionIn } from '../src/lib/practiceGen.ts'
import { signature } from '../src/lib/practiceMix.ts'
import { practiceType, typePrefs } from '../src/lib/practiceTypes.ts'
import type { Reader } from '../src/lib/readerPath.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import type { Question } from '../src/lib/types.ts'
import { quizLevel } from '../scripts/lib/pool.ts'
import { allWords, kanjiExtraAt, kanjiOptions, lessonsOf, rounds } from '../scripts/lib/rounds.ts'

const levels = new Map(LEVELS.map((l) => [l, quizLevel(l)]))
const kanjiOf = (level: Level, lesson: number) => levels.get(level)!.kanji.filter((k) => k.lesson === lesson)
const after = (map: AskedMap, qs: readonly Question[], round: number, result: (q: Question) => AskedResult = () => 'right') =>
  qs.reduce((m, q) => withAsked(m, askedSigs(q), { round, result: result(q) }), map)
const drawn = (qs: readonly Question[]) => qs.filter((q) => q.kind !== 'memory')

describe('a round of a kanji lesson', () => {
  it('has 10 to 15 questions like the other lessons, and at most four on one kanji', () => {
    expect([1, 2, 3, 6, 9, 10, 12, 30].map(kanjiRoundSize)).toEqual([4, 8, 10, 10, 12, 13, 15, 15])
  })

  it.each(['chinese', 'other'] as Reader[])('asks every kanji, types a single one once at most and few words (%s)', (reader) => {
    for (const level of LEVELS)
      for (const lesson of lessonsOf(level, 'kanji').filter((l) => !kanjiOf(level, l)[0].extra)) {
        const mine = kanjiOf(level, lesson)
        const opts = kanjiOptions(level, lesson, reader)
        const qs = buildKanjiPractice(mine, allWords(), opts, mulberry32(lesson))
        const where = `${level} ${lesson}`
        expect(new Set(drawn(qs).flatMap((q) => q.itemIds)).size, where).toBe(mine.length)
        expect(qs.filter((q) => q.kind === 'type').length, where).toBeLessThanOrEqual(4)
        const about = new Map(kanjiCandidates(mine, allWords(), opts, mulberry32(1)).map((c) => [c.sig, c]))
        expect(qs.filter((q) => about.get(signature(q))?.group === 'typedKanji').length, where).toBeLessThanOrEqual(1)
        // The reading of one word once a round, whatever the sentence and however it is answered.
        const words = qs.flatMap((q) => about.get(signature(q))?.reads ?? [])
        expect(new Set(words).size, where).toBe(words.length)
      }
  })

  it('for learners who do not read Chinese, readings stay a third', () => {
    for (const lesson of lessonsOf('N4', 'kanji')) {
      const qs = buildKanjiPractice(kanjiOf('N4', lesson), allWords(), kanjiOptions('N4', lesson, 'other'), mulberry32(lesson))
      const readings = qs.filter((q) => ['kanjiReading', 'typedReading'].includes(practiceType(q)))
      expect(readings.length, `lesson ${lesson}`).toBeLessThanOrEqual(Math.ceil(qs.length / 3))
    }
  })
})

describe('the round after it', () => {
  it('asks a missed kanji twice, in other ways', () => {
    for (const lesson of lessonsOf('N3', 'kanji').slice(0, 12)) {
      const missed = new Set<string>()
      const [one, two] = rounds('N3', 'kanji', lesson, 'chinese', 2, {
        answer: (q, i) => {
          if (i > 0 || q.kind === 'memory' || missed.size === 2) return true
          missed.add(q.itemIds[0])
          return false
        },
      })
      const n = (id: string) => drawn(two.questions).filter((q) => q.itemIds[0] === id).length
      const others = new Set(drawn(one.questions).map((q) => q.itemIds[0]).filter((id) => !missed.has(id)))
      // (Once where it has only one word left to ask about.)
      const all = kanjiCandidates(kanjiOf('N3', lesson), allWords(), kanjiOptions('N3', lesson, 'chinese'), mulberry32(1))
      const asked = new Set(one.questions.map(signature))
      const left = (id: string) => new Set(all.filter((c) => c.item === id && !asked.has(c.sig) && (c.reads || c.type !== 'kanji') && c.group !== 'typedKanji').map((c) => c.reads ?? c.sig)).size
      expect([...missed].some((id) => left(id) > 1)).toBe(true)
      for (const id of missed) {
        expect(n(id), `lesson ${lesson} ${id}`).toBeGreaterThanOrEqual(Math.min(2, left(id)))
        expect(n(id), `lesson ${lesson} ${id}`).toBeLessThanOrEqual(2)
      }
      for (const id of others) expect(n(id), `lesson ${lesson} ${id}`).toBeGreaterThanOrEqual(1)
      expect(two.repeats).toBe(0)
    }
  })

  it('when everything was asked: a missed question first, then those asked longest ago', () => {
    const mine = kanjiOf('N2', 8)
    const opts = kanjiOptions('N2', 8, 'chinese')
    const all = kanjiCandidates(mine, allWords(), opts, mulberry32(1)).map((c) => c.q)
    // One question on each kanji, how a word with it is read.
    const [wrong, ...rest] = mine.flatMap((k) => all.find((q) => q.kind === 'mc' && q.itemIds[0] === k.id && q.key?.startsWith('kr:')) ?? [])
    let map = after({}, all, 30_000_100)
    const old = rest.slice(0, 5)
    map = after(map, old, 30_000_001)
    map = after(map, [wrong], 30_000_100, () => 'wrong')
    const sigs = buildKanjiPractice(mine, allWords(), { ...opts, memory: memoryOf(map) }, mulberry32(4)).map(signature)
    expect(sigs).toContain(signature(wrong))
    for (const q of old) expect(sigs).toContain(signature(q))
  })

  it('does not ask what the lesson of the word just asked', () => {
    const mine = kanjiOf('N5', 3)
    const opts = kanjiOptions('N5', 3, 'chinese')
    const typed = kanjiCandidates(mine, allWords(), opts, mulberry32(1)).filter((c) => c.type === 'typedReading')
    expect(typed.length).toBeGreaterThan(10)
    // The word's own lesson remembers them under the same names.
    const map = Object.fromEntries(Object.entries(after({}, typed.map((c) => c.q), 30_000_000)))
    const qs = buildKanjiPractice(mine, allWords(), { ...opts, memory: memoryOf(map) }, mulberry32(2))
    expect(qs.filter((q) => practiceType(q) === 'typedReading')).toEqual([])
  })
})

describe('the words and sentences of a kanji lesson', () => {
  it('asks further words and the new sentences of N5 and N4', () => {
    for (const level of ['N5', 'N4'] as const) {
      const all = lessonsOf(level, 'kanji').flatMap((l) => kanjiCandidates(kanjiOf(level, l), allWords(), kanjiOptions(level, l, 'chinese'), mulberry32(1)))
      expect(all.filter((c) => c.sig.startsWith('sent:')).length, level).toBeGreaterThan(level === 'N5' ? 100 : 400)
    }
    const words = lessonsOf('N3', 'kanji').flatMap((l) => kanjiExtraAt('N3', l).words)
    expect(words.length).toBeGreaterThan(90)
  })

  it('has nothing before it is taught, and more once the learner has come that far', () => {
    for (const level of LEVELS) {
      const { path, vocab } = levels.get(level)!
      const lessonOf = new Map(vocab.map((v) => [v.id, v.lesson]))
      for (const lesson of lessonsOf(level, 'kanji')) {
        const step = `kanji:${lesson}`
        const extra = kanjiExtraAt(level, lesson)
        for (const w of extra.words) if (lessonOf.has(w.id) && positionIn(path!, `vocab:${lessonOf.get(w.id)}`) > positionIn(path!, step)) expect(w.step, `${level} ${lesson} ${w.id}`).toBe(`vocab:${lessonOf.get(w.id)}`)
        const now = reachedKanjiExtra(extra, path!, step, { cards: {} })
        expect([...now.words, ...now.sentences].every((x) => positionIn(path!, x.step) <= positionIn(path!, step))).toBe(true)
      }
    }
    // A lesson with words that wait: all of its words are there when everything up to the last of them is skipped as known.
    const lesson = lessonsOf('N5', 'kanji').find((l) => kanjiExtraAt('N5', l).words.some((w) => w.step.startsWith('vocab:')))!
    const extra = kanjiExtraAt('N5', lesson)
    const { path, vocab, grammar } = levels.get('N5')!
    const skipped = Object.fromEntries([...new Set([...vocab.map((v) => `N5:vocab:${v.lesson}`), ...grammar.map((g) => `N5:grammar:${g.lesson}`)])].map((k) => [k, 1]))
    const start = reachedKanjiExtra(extra, path!, `kanji:${lesson}`, { cards: {} })
    const end = reachedKanjiExtra(extra, path!, `kanji:${lesson}`, { cards: {}, skipped })
    expect(start.words.length).toBeLessThan(end.words.length)
    expect(end.words.length).toBe(extra.words.length)
  })

  it('still works with a copy saved for offline use before there were any', () => {
    const { extra: _none, ...opts } = kanjiOptions('N4', 6, 'chinese')
    const qs = buildKanjiPractice(kanjiOf('N4', 6), allWords(), opts, mulberry32(1))
    expect(qs.length).toBeGreaterThanOrEqual(10)
    // It does not have the other readings a typed word may have.
    expect(qs.some((q) => practiceType(q) === 'typedReading')).toBe(false)
  })
})

describe('every question of a kanji lesson answered', () => {
  const mine = kanjiOf('N2', 38)
  const opts: KanjiPracticeOptions = kanjiOptions('N2', 38, 'other')

  it('is said on the result page: after the last one, not before, and not for a skipped one', () => {
    let map: AskedMap = {}
    const all = kanjiCandidates(mine, allWords(), opts, mulberry32(1)).filter((c) => c.group !== 'typedKanji')
    expect(all.length).toBeGreaterThan(2)
    for (const [i, c] of all.entries()) {
      expect(kanjiDone(mine, allWords(), opts, memoryOf(map))).toBe(false)
      if (i === all.length - 1) expect(kanjiDone(mine, allWords(), opts, memoryOf(after(map, [c.q], 30_000_000, () => 'skipped')))).toBe(false)
      map = after(map, [c.q], 30_000_000 + i)
    }
    expect(kanjiDone(mine, allWords(), opts, memoryOf(map))).toBe(true)
  })

  it('counts only the kinds of question that are on', () => {
    const prefs = typePrefs(['write', 'parts', 'memory'], {}, true)
    const all = kanjiCandidates(mine, allWords(), { ...opts, prefs }, mulberry32(1))
    expect(all.some((c) => ['write', 'parts'].includes(c.type))).toBe(false)
    expect(kanjiDone(mine, allWords(), { ...opts, prefs }, memoryOf(after({}, all.map((c) => c.q), 30_000_000)))).toBe(true)
  })
})
