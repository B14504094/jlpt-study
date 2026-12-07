// Step 1 helper: look up how certain words are written in the built vocabulary (data only, not the engine).
import { readFileSync } from 'node:fs'

interface W {
  id: string
  word: string
  reading: string
  pos: string[]
  verbGroup?: number
  adjType?: string
  alt?: unknown
}
const all: W[] = []
for (const lv of ['n5', 'n4', 'n3', 'n2', 'n1']) {
  all.push(...(JSON.parse(readFileSync(`src/data/vocab/${lv}.json`, 'utf8')) as W[]))
}
const args = process.argv.slice(2)
const mode = args[0]
if (mode === 'stats') {
  const posCount = new Map<string, number>()
  let verbs = 0
  let adjs = 0
  const groups = new Map<string, number>()
  for (const w of all) {
    for (const p of w.pos) posCount.set(p, (posCount.get(p) ?? 0) + 1)
    if (w.verbGroup !== undefined) {
      verbs++
      groups.set('g' + w.verbGroup, (groups.get('g' + w.verbGroup) ?? 0) + 1)
    }
    if (w.adjType !== undefined) {
      adjs++
      groups.set('a-' + w.adjType, (groups.get('a-' + w.adjType) ?? 0) + 1)
    }
  }
  console.log('total', all.length, 'verbs', verbs, 'adjs', adjs)
  console.log([...posCount.entries()].sort((a, b) => b[1] - a[1]))
  console.log([...groups.entries()])
  console.log('keys of first verb', Object.keys(all.find((w) => w.verbGroup !== undefined)!))
} else if (mode === 'find') {
  for (const q of args.slice(1)) {
    const hits = all.filter((w) => w.word === q || w.reading === q)
    console.log(q, '=>', hits.length ? hits.map((w) => `${w.id} ${w.word}(${w.reading}) pos=${w.pos.join(',')} vg=${w.verbGroup ?? '-'} adj=${w.adjType ?? '-'} alt=${JSON.stringify(w.alt ?? null)}`).join(' | ') : 'NOT FOUND')
  }
} else if (mode === 'end') {
  // words whose dictionary form ends with a given string
  for (const q of args.slice(1)) {
    const hits = all.filter((w) => w.word.endsWith(q) && (w.verbGroup !== undefined || w.adjType !== undefined))
    console.log(q, hits.length, hits.map((w) => `${w.word}(${w.reading})[${w.verbGroup ?? w.adjType}]`).join(' '))
  }
}
