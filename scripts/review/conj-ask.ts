// Review helper: prints the questions the drill really builds for "vocabId form" pairs given on the command line
// (typed question with what it accepts, and a few multiple-choice variants).
// Run: npx tsx scripts/review/conj-ask.ts n2-v-0841 dict n1-v-0956 masu < /dev/null
import { readFileSync } from 'node:fs'
import { conjGroupQuestion, conjMcQuestion, conjTypeQuestion, drillable } from '../../src/lib/conjDrill.ts'
import type { ConjForm } from '../../src/lib/conjugate.ts'
import type { VocabItem } from '../../src/data/schema.ts'
import type { Txt } from '../../src/lib/types.ts'

function rngOf(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}
const plain = (s: string) => s.replace(/\{([^|}]*)\|[^}]*\}/g, '$1')
const txt = (o: Txt | undefined) => (!o ? '' : o.t === 'ja' ? plain(o.furi) : o.text.en)

const all = new Map<string, VocabItem>()
for (const lv of ['n5', 'n4', 'n3', 'n2', 'n1']) for (const v of JSON.parse(readFileSync(`src/data/vocab/${lv}.json`, 'utf8')) as VocabItem[]) all.set(v.id, v)

const a = process.argv.slice(2)
for (let i = 0; i + 1 < a.length; i += 2) {
  const v = all.get(a[i])
  const form = a[i + 1] as ConjForm | 'group'
  if (!v) {
    console.log(`${a[i]}: not found`)
    continue
  }
  const c = drillable(v)
  if (!c) {
    console.log(`${v.id} ${v.word}: not drillable`)
    continue
  }
  console.log(`${v.id} ${v.word}(${v.reading}) -> drilled as ${c.word}(${c.reading}) group ${c.group}, form ${form}`)
  if (form === 'group') {
    const g = conjGroupQuestion(v, c)
    console.log(g ? `  group question: prompt ${txt(g.prompt)}; hint ${g.hint ? g.hint.en : '(none)'}; answer ${txt(g.options[g.answer])}` : '  no group question')
    continue
  }
  const tq = conjTypeQuestion(v, c, form)
  console.log(tq ? `  typed: prompt ${plain(tq.word)} [${tq.word}]; answer reading ${tq.reading}; accept ${(tq.accept ?? []).join(' / ')}; shown answer ${plain(tq.answer ?? '')}` : '  no typed question')
  const seen = new Set<string>()
  for (let seed = 1; seed <= 10; seed++) {
    const q = conjMcQuestion(v, c, form, rngOf(seed))
    if (!q) continue
    const line = `  mc: prompt ${txt(q.prompt)}; hint ${q.hint ? q.hint.en : '(none)'}; options ${q.options.map(txt).join(' | ')}; keyed ${txt(q.options[q.answer])}`
    if (!seen.has(line)) console.log(line)
    seen.add(line)
    if (seen.size >= 4) break
  }
  if (tq?.explain) console.log(`  explain: ${tq.explain.en}`)
}
