/**
 * Review: a few real generated questions to quote in the findings, and counts that need the data.
 *   npx tsx scripts/review/samples.ts < /dev/null
 */
import { homophoneKanji, kanjiReadingQuestion, kanjiWritingQuestion } from '../../src/lib/checkpoint.ts'
import { buildGrammarSession, buildVocabSession, canTypeReading } from '../../src/lib/questions.ts'
import { mulberry32 } from '../../src/lib/rng.ts'
import { loadAllLevels } from './lib/data.ts'

const plain = (o: unknown): string => {
  const s = JSON.stringify(o)
  const m = s.match(/"text":"([^"]*)"/) ?? s.match(/"ja":"([^"]*)"/)
  const raw = m ? m[1] : s
  return raw.replace(/\{([^|}]*)\|[^}]*\}/g, '$1')
}

for (const L of loadAllLevels()) {
  const pool = [...new Set(L.vocab.flatMap((v) => [...v.word].filter((c) => c >= '一' && c <= '鿿')))]
  const same = homophoneKanji(L.vocab)
  const rng = mulberry32(42)
  const out: string[] = []
  for (const v of L.vocab) {
    if (out.length >= 4) break
    if ([...v.word].filter((c) => c >= '一' && c <= '鿿').length < 2) continue
    if (rng() > 0.02) continue
    const q = kanjiWritingQuestion(v, pool, same, rng)
    if (q) out.push(`${v.word}（${v.reading}）: ${q.options.map((o, i) => (i === q.answer ? '*' : '') + plain(o)).join(' / ')}`)
  }
  console.log(`${L.level} kanji-writing samples (seed 42):`)
  for (const s of out) console.log('   ', s)

  // homograph vocabulary items that are both asked as typed-reading questions
  const byWord = new Map<string, string[]>()
  for (const v of L.vocab) if (canTypeReading(v)) byWord.set(v.word, [...(byWord.get(v.word) ?? []), `${v.reading}=${v.meanings.en[0]}`])
  const dup = [...byWord].filter(([, r]) => new Set(r.map((x) => x.split('=')[0])).size > 1)
  console.log(`${L.level} words listed twice with different readings (typed question shows the same kanji): ${dup.length}`)
  console.log('   ', dup.slice(0, 14).map(([w, r]) => `${w}: ${r.join(' | ')}`).join('; ').slice(0, 900))

  // how many times is one item answered in a single session?
  const lessons = [...new Set(L.grammar.map((g) => g.lesson))]
  let maxG = 0
  let sumG = 0
  let nG = 0
  for (const lesson of lessons) {
    const pts = L.grammar.filter((g) => g.lesson === lesson)
    const qs = buildGrammarSession(pts, L.grammar, {}, mulberry32(7))
    const n = new Map<string, number>()
    for (const q of qs) for (const id of q.itemIds) n.set(id, (n.get(id) ?? 0) + 1)
    for (const c of n.values()) {
      maxG = Math.max(maxG, c)
      sumG += c
      nG++
    }
  }
  const vLessons = [...new Set(L.vocab.map((v) => v.lesson))]
  let maxV = 0
  let twice = 0
  let items = 0
  for (const lesson of vLessons) {
    const ws = L.vocab.filter((v) => v.lesson === lesson)
    const qs = buildVocabSession(ws, L.vocab, { listen: true }, mulberry32(7))
    const n = new Map<string, number>()
    for (const q of qs) for (const id of q.itemIds) n.set(id, (n.get(id) ?? 0) + 1)
    for (const c of n.values()) {
      maxV = Math.max(maxV, c)
      items++
      if (c >= 2) twice++
    }
  }
  console.log(`${L.level} one session: a grammar point is answered up to ${maxG} times (mean ${(sumG / nG).toFixed(2)}); a word up to ${maxV} times, ${twice} of ${items} asked words at least twice`)
  void kanjiReadingQuestion
}
