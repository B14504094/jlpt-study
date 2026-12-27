/** Checks for the texts of the mock exams and the extra practice, beside those every text has (./checks.ts). */
import type { Guide, ItemType, Level, TextSet } from '../../src/data/schema.ts'
import { stripFurigana } from '../../src/lib/furigana.ts'
import { LISTENING_FORMAT, PASSAGE_FORMAT } from '../../src/lib/mock.ts'
import { clozeProblems, listeningProblems, passageProblems } from './checks.ts'

const longestRight = (q: { options: readonly string[]; answer: number }) => {
  const n = q.options.map((o) => stripFurigana(o).length)
  return n.every((x, i) => i === q.answer || x < n[q.answer])
}

export function textSetProblems(s: TextSet, level: Level): string[] {
  const out = [
    ...s.passages.flatMap((p) => passageProblems(p, level).map((x) => `${p.id}: ${x}`)),
    ...s.cloze.flatMap((c) => clozeProblems(c, level).map((x) => `${c.id}: ${x}`)),
    ...s.items.flatMap((it) => listeningProblems(it, level).map((x) => `${it.id}: ${x}`)),
  ]
  // The options are not shown in the order they were written in, so an explanation names them by their words.
  const COUNTS = /第[一二三四]句[^，。]{0,4}[說講問是變回]|最後一句|\b[Tt]he (?:second|third|last|last one) (?:tells|speaks|asks|gives|says|would|is about)/
  for (const [id, e] of [...s.passages.flatMap((p) => p.questions.map((q) => [p.id, q.explain] as const)), ...s.cloze.flatMap((c) => c.blanks.map((b) => [c.id, b.explain] as const)), ...s.items.map((i) => [i.id, i.explain] as const)])
    if (COUNTS.test(e.en) || COUNTS.test(e.zhHant)) out.push(`${id}: the explanation counts the options`)
  // Who takes the longest option, or always the same place, must not do better than by chance (reading options are shuffled).
  const groups = {
    reading: s.passages.flatMap((p) => p.questions),
    'text grammar': s.cloze.flatMap((c) => c.blanks),
    'printed options': s.items.filter((x) => x.options.length === 4),
    'spoken options': s.items.filter((x) => x.options.length === 3),
  }
  for (const [name, all] of Object.entries(groups)) {
    if (all.length < 8) continue
    const longest = all.filter(longestRight).length
    if (longest > all.length * 0.4) out.push(`${name}: the right option is the longest in ${longest} of ${all.length}`)
    const places = all[0].options.length
    // At N3 to N1 the places of the recordings, which the page does not shuffle, are even.
    const counts = Array.from({ length: places }, (_, i) => all.filter((q) => q.answer === i).length)
    if (name.endsWith(' options') && /^N[1-3]$/.test(level) && Math.max(...counts) - Math.min(...counts) > 1) out.push(`${name}: the right answers are not spread evenly (${counts.join(', ')})`)
    for (let i = 0; i < places; i++) {
      const n = counts[i]
      if (n < all.length / places / 2 || n > (all.length / places) * 1.6) out.push(`${name}: option ${i + 1} is right in ${n} of ${all.length}`)
    }
  }
  return out
}

/** What a set lacks for one mock exam, or has too much of. */
export function mockShortages(s: TextSet, guide: Guide['levels'][number]): string[] {
  const has = (t: ItemType) => {
    const f = PASSAGE_FORMAT[t]
    return f === 'cloze' ? s.cloze.length : f ? s.passages.filter((p) => p.format === f).length : s.items.filter((i) => i.format === LISTENING_FORMAT[t]).length
  }
  return ([...Object.keys(PASSAGE_FORMAT), ...Object.keys(LISTENING_FORMAT)] as ItemType[]).flatMap((t) => (has(t) === (guide.mock[t] ?? 0) ? [] : [`${t}: ${has(t)}, an exam has ${guide.mock[t] ?? 0}`]))
}
