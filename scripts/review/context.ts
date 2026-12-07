/**
 * Review: how plausible are the wrong choices of the "context" (fill the blank with a word) questions?
 * For every word of every level, with 4 seeds, counts the wrong choices that a learner can rule out
 * by grammar alone (another word class than the answer), and the numbers / counters / pronouns
 * mixed into noun questions.
 *
 *   npx tsx scripts/review/context.ts < /dev/null
 */
import { contextQuestion } from '../../src/lib/checkpoint.ts'
import { posGroup, wordTxt } from '../../src/lib/questions.ts'
import { mulberry32 } from '../../src/lib/rng.ts'
import type { VocabItem } from '../../src/data/schema.ts'
import { loadAllLevels } from './lib/data.ts'

const cls = (v: VocabItem): string => {
  const p = v.pos as readonly string[]
  if (p.includes('v1') || p.includes('v5') || p.includes('vk')) return 'verb'
  if (p.includes('adj-i')) return 'adj-i'
  if (p.includes('adj-na')) return 'adj-na'
  if (p.includes('adj-pn')) return 'adj-pn'
  if (p.includes('vs')) return p.includes('n') ? 'noun-suru' : 'verb'
  if (p.includes('adv') && !p.includes('n')) return 'adv'
  if (p.includes('num') || p.includes('ctr')) return 'number'
  if (p.includes('pn')) return 'pronoun'
  if (p.includes('n') || p.includes('adj-no')) return 'noun'
  if (p.includes('adv')) return 'adv'
  return 'other'
}
const nounish = (c: string) => c === 'noun' || c === 'noun-suru'

const levels = loadAllLevels()
for (const L of levels) {
  const byId = new Map(L.vocab.map((v) => [v.id, v]))
  const byText = new Map<string, VocabItem>()
  for (const x of L.vocab) if (!byText.has(JSON.stringify(wordTxt(x)))) byText.set(JSON.stringify(wordTxt(x)), x)
  let questions = 0
  let distractors = 0
  let otherGroup = 0
  let otherClass = 0
  let qWithOtherClass = 0
  let qAllOtherClass = 0
  const examples: string[] = []
  for (const seed of [1, 7, 42, 2026]) {
    const rng = mulberry32(seed)
    for (const v of L.vocab) {
      const q = contextQuestion(v, L.vocab, rng)
      if (!q) continue
      questions++
      // options are words: find them again by display text
      const optionText = (o: unknown) => JSON.stringify(o)
      const key = cls(v)
      let bad = 0
      q.options.forEach((o, i) => {
        if (i === q.answer) return
        distractors++
        const text = optionText(o)
        const cand = byText.get(text)
        if (!cand) return
        if (posGroup(cand.pos) !== posGroup(v.pos)) otherGroup++
        const c = cls(cand)
        const same = c === key || (nounish(c) && nounish(key))
        if (!same) {
          otherClass++
          bad++
          if (examples.length < 12 && seed === 1 && questions % 37 === 0) {
            examples.push(`${v.example.ja.replace(v.example.target, '（　）')}  answer ${v.word} [${key}] / wrong choice ${cand.word} [${c}]`)
          }
        }
      })
      if (bad > 0) qWithOtherClass++
      if (bad === 3) qAllOtherClass++
    }
  }
  console.log(
    `${L.level}: ${questions} context questions, ${distractors} wrong choices; another part-of-speech group (fallback tier) ${otherGroup}; another word class ${otherClass} (${((100 * otherClass) / distractors).toFixed(1)}%); questions with at least one such choice ${qWithOtherClass} (${((100 * qWithOtherClass) / questions).toFixed(1)}%), with all three ${qAllOtherClass}`,
  )
  for (const e of examples) console.log('   ', e)
}
