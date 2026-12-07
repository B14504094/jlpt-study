// Review helper: multiple-choice distractors that are real Japanese because another verb / another conjugation class
// shares the spelling.
//  (a) verbs JMdict lists in BOTH classes (v5* and v1) with the same written form and reading (湿気る): the "treated as the
//      other group" distractors are then valid forms.
//  (b) Group 1 verbs whose ます-stem + る is an ichidan verb in JMdict with the same kanji (足る → 足りる): in the
//      "dictionary form" question the prompt (足ります) fits both verbs.
// Run: npx tsx scripts/review/conj-collisions.ts < /dev/null
import { readFileSync } from 'node:fs'
import { conjugate } from '../../src/lib/conjugate.ts'
import { conjMcQuestion, drillable } from '../../src/lib/conjDrill.ts'
import { jmdictByKanji, jmdictFile, readingsFor, type JmEntry } from '../lib/jmdict.ts'
import type { VocabItem } from '../../src/data/schema.ts'

const file = jmdictFile()
if (!file) throw new Error('JMdict not found')
const byKanji = jmdictByKanji(file)
const posOf = (e: JmEntry) => new Set(e.sense.flatMap((s) => s.partOfSpeech))

function rngOf(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}
const plain = (s: string) => s.replace(/\{([^|}]*)\|[^}]*\}/g, '$1')

for (const lv of ['n5', 'n4', 'n3', 'n2', 'n1']) {
  const vocab = JSON.parse(readFileSync(`src/data/vocab/${lv}.json`, 'utf8')) as VocabItem[]
  for (const v of vocab) {
    if (v.verbGroup !== 1 && v.verbGroup !== 2) continue
    if (v.word.includes('〜')) continue
    const entries = (byKanji.get(v.word) ?? []).filter((e) => readingsFor(e, v.word).includes(v.reading))
    // (a) both classes
    const tags = new Set(entries.flatMap((e) => [...posOf(e)]))
    const godan = [...tags].some((t) => t.startsWith('v5'))
    const ichidan = [...tags].some((t) => t === 'v1' || t === 'v1-s')
    if (godan && ichidan) {
      const c = drillable(v, 'verb')
      const shown: string[] = []
      if (c) {
        for (const form of ['masu', 'nai', 'te', 'ta'] as const) {
          for (let seed = 1; seed <= 12; seed++) {
            const q = conjMcQuestion(v, c, form, rngOf(seed))
            if (!q) continue
            const other = conjugate(v.word, v.reading, v.verbGroup === 1 ? 2 : 1, form)
            const opts = q.options.map((o) => (o.t === 'ja' ? plain(o.furi) : JSON.stringify(o)))
            if (other && opts.includes(other.word)) {
              shown.push(`${form}: options ${opts.join(' | ')} (answer ${opts[q.answer]}; ${other.word} is the other class's form)`)
              break
            }
          }
        }
      }
      console.log(`(a) ${v.id} ${v.word}(${v.reading}) group ${v.verbGroup}; JMdict ${[...tags].filter((t) => t.startsWith('v')).join(',')}\n    ${shown.join('\n    ') || 'no such distractor seen in 12 seeds'}`)
    }
    // (b) ます-stem + る is another verb
    if (v.verbGroup === 1) {
      const masu = conjugate(v.word, v.reading, 1, 'masu')
      if (!masu) continue
      const twin = masu.word.slice(0, -2) + 'る'
      const twinReading = masu.reading.slice(0, -2) + 'る'
      const hit = (byKanji.get(twin) ?? []).filter((e) => readingsFor(e, twin).includes(twinReading) && [...posOf(e)].some((t) => t === 'v1'))
      if (hit.length && /[㐀-鿿]/.test(twin)) {
        console.log(`(b) ${v.id} ${v.word}(${v.reading}): ます-form ${masu.word} is also the ます-form of ${twin}(${twinReading}) [JMdict v1${hit[0].kanji.find((k) => k.text === twin)?.common ? ', common' : ''}]`)
      }
    }
  }
}
