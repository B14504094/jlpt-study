// Review helper: "dictionary form" questions show the ます-form and ask for the dictionary form. This lists prompts that
// fit more than one verb: (1) two vocabulary verbs with the same written ます-form, (2) a Group 1 verb whose
// ます-stem + る is a real ichidan verb (JMdict). For each it prints the questions the drill really builds.
// Run: npx tsx scripts/review/conj-dict-prompt.ts < /dev/null
import { readFileSync } from 'node:fs'
import { conjugate } from '../../src/lib/conjugate.ts'
import { conjMcQuestion, conjTypeQuestion, drillable } from '../../src/lib/conjDrill.ts'
import { checkReading } from '../../src/lib/kana.ts'
import type { VocabItem } from '../../src/data/schema.ts'

function rngOf(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}
const plain = (s: string) => s.replace(/\{([^|}]*)\|[^}]*\}/g, '$1')

const all: VocabItem[] = []
for (const lv of ['n5', 'n4', 'n3', 'n2', 'n1']) all.push(...(JSON.parse(readFileSync(`src/data/vocab/${lv}.json`, 'utf8')) as VocabItem[]))

const byMasu = new Map<string, VocabItem[]>()
for (const v of all) {
  if (v.verbGroup !== 1 && v.verbGroup !== 2) continue
  if (v.word.includes('〜')) continue
  const m = conjugate(v.word, v.reading, v.verbGroup, 'masu')
  if (!m) continue
  const key = m.word
  const list = byMasu.get(key)
  if (list) list.push(v)
  else byMasu.set(key, [v])
}
for (const [masu, list] of byMasu) {
  const dicts = new Set(list.map((v) => v.word))
  if (dicts.size < 2) continue
  console.log(`ます-form ${masu} belongs to: ${list.map((v) => `${v.id} ${v.word}(${v.reading}) g${v.verbGroup}`).join('; ')}`)
  for (const v of list) {
    const c = drillable(v, 'verb')
    if (!c) continue
    const tq = conjTypeQuestion(v, c, 'dict')
    if (tq) {
      for (const other of list) {
        if (other.id === v.id) continue
        console.log(`  typed question for ${v.word}: prompt ${plain(tq.word)}, answer ${tq.reading}; typing ${other.reading} -> ${checkReading(other.reading, tq.reading, tq.accept) ? 'accepted' : 'REJECTED'}; typing ${other.word} -> ${checkReading(other.word, tq.reading, tq.accept) ? 'accepted' : 'REJECTED'}`)
      }
    }
    for (let seed = 1; seed <= 8; seed++) {
      const q = conjMcQuestion(v, c, 'dict', rngOf(seed))
      if (!q) continue
      const opts = q.options.map((o) => (o.t === 'ja' ? plain(o.furi) : JSON.stringify(o)))
      const clash = list.filter((o) => o.id !== v.id && opts.includes(o.word))
      if (clash.length) {
        console.log(`  multiple choice for ${v.word}: prompt ${q.prompt?.t === 'ja' ? plain(q.prompt.furi) : ''}; options ${opts.join(' | ')}; keyed answer ${opts[q.answer]}; ${clash.map((o) => o.word).join(', ')} is marked wrong`)
        break
      }
    }
  }
}
