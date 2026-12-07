// Lists intransitive-only verbs of the given levels with the potential form the engine builds (for the manual review of
// "potential of a non-volitional verb").
// Run: npx tsx scripts/review/conj-list-vi.ts n5 n4 < /dev/null
import { readFileSync } from 'node:fs'
import { conjugate, isUsedForm } from '../../src/lib/conjugate.ts'
import type { VocabItem } from '../../src/data/schema.ts'

const levels = process.argv.slice(2)
for (const lv of levels.length ? levels : ['n5', 'n4']) {
  const vocab = JSON.parse(readFileSync(`src/data/vocab/${lv}.json`, 'utf8')) as VocabItem[]
  const out: string[] = []
  for (const v of vocab) {
    if (v.verbGroup !== 1 && v.verbGroup !== 2) continue
    if (v.word.includes('〜')) continue
    if (!v.pos.includes('vi') || v.pos.includes('vt')) continue
    const p = isUsedForm(v.word, 'potential') ? conjugate(v.word, v.reading, v.verbGroup, 'potential') : null
    out.push(`${v.word}(${v.reading})→${p ? p.word : '—'}`)
  }
  console.log(`${lv} vi-only verbs: ${out.length}`)
  console.log(out.join('  '))
}
