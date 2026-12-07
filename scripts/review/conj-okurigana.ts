// Review helper: headwords of conjugating words whose spelling (okurigana) differs from the spelling used in the
// entry's own example sentence, or which are a later, shorter-okurigana variant of the first JMdict written form.
// For each hit it also shows what the typed drill accepts, so "the standard spelling is rejected" is evidence, not a guess.
// Run: npx tsx scripts/review/conj-okurigana.ts < /dev/null
import { readFileSync } from 'node:fs'
import { conjugate, type ConjGroup, type ConjForm } from '../../src/lib/conjugate.ts'
import { checkReading } from '../../src/lib/kana.ts'
import { jmdictByKanji, jmdictFile, readingsFor } from '../lib/jmdict.ts'
import type { VocabItem } from '../../src/data/schema.ts'

const KANJI = /[㐀-鿿々]/
const stripKana = (s: string) => [...s].filter((c) => KANJI.test(c)).join('')

const file = jmdictFile()
const byKanji = file ? jmdictByKanji(file) : new Map()
const rows: string[] = []
// kana that can follow the stem of a Group 1 verb, by dictionary ending
const ROWS: Record<string, string> = { う: 'わいうえおっ', つ: 'たちつてとっ', る: 'らりるれろっ', く: 'かきくけこいっ', ぐ: 'がぎぐげごい', す: 'さしすせそ', ぬ: 'なにぬねのん', ぶ: 'ばびぶべぼん', む: 'まみむめもん' }

for (const lv of ['n5', 'n4', 'n3', 'n2', 'n1']) {
  const vocab = JSON.parse(readFileSync(`src/data/vocab/${lv}.json`, 'utf8')) as VocabItem[]
  for (const v of vocab) {
    if (v.verbGroup !== 1 && v.verbGroup !== 2 && v.adjType !== 'i') continue
    if (v.word.includes('〜') || !KANJI.test(v.word)) continue
    const stem = v.word.slice(0, -1)
    const notes: string[] = []

    // (a) the entry's own example writes the word differently
    const target = v.example?.target ?? ''
    const rowKana = v.verbGroup === 1 ? ROWS[v.word.slice(-1)] ?? '' : ''
    const at = target.indexOf(stem)
    const next = at >= 0 ? target.charAt(at + stem.length) : ''
    const fits = at >= 0 && (v.verbGroup !== 1 || next === '' || rowKana.includes(next))
    if (target && KANJI.test(target) && !fits && stripKana(target).includes(stripKana(stem))) {
      notes.push(`example writes it ${target}`)
    }

    // (b) JMdict: an earlier written form of the same entry has the same kanji but more okurigana
    const entries = (byKanji.get(v.word) ?? []).filter((e: Parameters<typeof readingsFor>[0]) => readingsFor(e, v.word).includes(v.reading))
    for (const e of entries) {
      const idx = e.kanji.findIndex((k: { text: string }) => k.text === v.word)
      const first = e.kanji[0]
      if (idx > 0 && stripKana(first.text) === stripKana(v.word) && first.text.length > v.word.length) {
        notes.push(`JMdict lists ${first.text} first (${v.word} is variant ${idx + 1}${e.kanji[idx].tags.length ? ', tags ' + e.kanji[idx].tags.join(',') : ''})`)
      }
    }
    if (!notes.length) continue

    // what the typed drill would accept for the て form (verbs) / past (adjectives)
    const group = (v.verbGroup ?? 'i') as ConjGroup
    const form: ConjForm = v.verbGroup ? 'te' : 'past'
    const ans = conjugate(v.word, v.reading, group, form)
    const accept = ans ? [ans.word, ...ans.alt.flatMap((a) => [a.reading, a.word])] : []
    rows.push(`${v.id} ${v.word}(${v.reading}) | ${notes.join('; ')} | engine ${form}: ${ans?.word} (${ans?.reading}); accept ${accept.join(' / ')}`)
  }
}
console.log(rows.join('\n'))
console.log(`\n${rows.length} headwords`)

// spot check of the grader with the standard spellings
const spot: [string, string, ConjGroup, ConjForm, string][] = [
  ['終る', 'おわる', 1, 'te', '終わって'],
  ['曲る', 'まがる', 1, 'masu', '曲がります'],
  ['代る', 'かわる', 1, 'te', '代わって'],
  ['下す', 'おろす', 1, 'te', '下ろして'],
]
for (const [w, r, g, f, typed] of spot) {
  const ans = conjugate(w, r, g, f)!
  const accept = [ans.word, ...ans.alt.flatMap((a) => [a.reading, a.word])]
  console.log(`${w} ${f}: answer ${ans.word}; typed ${typed} -> ${checkReading(typed, ans.reading, accept) ? 'accepted' : 'REJECTED'}; typed ${ans.reading} -> ${checkReading(ans.reading, ans.reading, accept) ? 'accepted' : 'REJECTED'}`)
}
