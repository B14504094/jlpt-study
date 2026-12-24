/**
 * After words were added to the lessons, or moved to the old words (content/vocab/old.json):
 *
 *   npx tsx scripts/judge/update.ts
 *
 * takes the words that left out of the judged options (src/data/checked) and writes what has to be judged now to
 * .judge/need.json: every question of a new word, the questions that lost too many options, and those whose word or
 * sentence was changed. Then `rows.ts new`, two judges, `apply.ts new`; `rows.ts new-spelling` (made from the judged spellings) the same way;
 * `rows.ts new-cloze` last.
 *
 * An option set that only got shorter is still what two judges passed, so its place in content/judged.json is renewed.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { LEVELS, type Level, type VocabItem } from '../../src/data/schema.ts'
import { MIN_WRONG, type CheckedFile, type StoredVocab } from '../../src/lib/checked.ts'

const read = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T
const words = LEVELS.flatMap((l) => read<VocabItem[]>(`src/data/vocab/${l.toLowerCase()}.json`))
const checked = new Map<Level, CheckedFile>(LEVELS.map((l) => [l, read<CheckedFile>(`src/data/checked/${l.toLowerCase()}.json`)]))
const ids = new Set(words.map((v) => v.id))
/** (A minimal pair can be with a form of a verb: `n5-v-0340#te`.) */
const here = (id: string) => ids.has(id.split('#')[0])
// The questions made from judged options wait for them: kept from the last run (delete .judge/need.json before a new batch of words).
const later = existsSync('.judge/need.json') ? read<string[]>('.judge/need.json').filter((k) => /^(kz|cz):/.test(k) && here(k.split(':')[1])) : []
const need = new Set<string>(later)
const touched = new Set<string>()

for (const l of LEVELS) {
  const f = checked.get(l)!
  for (const id of Object.keys(f.vocab)) if (!here(id)) delete f.vocab[id]
  for (const [id, s] of Object.entries(f.vocab) as [string, Partial<StoredVocab>][]) {
    const list = (type: 'm' | 'cx') => {
      const was = s[type]
      if (!was || was.every(here)) return
      const w = was.filter(here)
      if (w.length >= MIN_WRONG) (s[type] = w), touched.add(`${type}:${id}`)
      else (delete s[type], need.add(`${type}:${id}`))
    }
    list('m')
    list('cx')
    if (s.sy && ![s.sy.a, ...s.sy.w].every(here)) {
      const w = s.sy.w.filter(here)
      if (here(s.sy.a) && w.length >= MIN_WRONG) (s.sy = { a: s.sy.a, w }), touched.add(`sy:${id}`)
      else (delete s.sy, need.add(`sy:${id}`))
    }
    for (const type of ['odd', 'odk'] as const) {
      const o = s[type]
      if (!o || [...o.in, ...o.out].every(here)) continue
      const [members, out] = [o.in.filter(here), o.out.filter(here)]
      if (members.length >= 2 && out.length) (s[type] = { ...o, in: members, out }), touched.add(`${type}:${id}`)
      else (delete s[type], need.add(`${type}:${id}`))
    }
    if (s.clash) {
      s.clash = s.clash.filter(here)
      if (!s.clash.length) delete s.clash
    }
    if (s.mp) {
      s.mp = s.mp.filter((p) => here(p.id))
      if (!s.mp.length) delete s.mp
    }
  }
  for (const [id, s] of Object.entries(f.kanji)) if (s.fill && !here(s.fill.v)) (delete s.fill, need.add(`kf:${id}`))
}

// The rest of the judge tools read the data with its options, which has to be in order by now: one line an item, as they write it.
const sorted = <T>(o: Record<string, T>) => `{\n${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${JSON.stringify(o[k])}`).join(',\n')}\n}`
for (const l of LEVELS) {
  const f = checked.get(l)!
  writeFileSync(`src/data/checked/${l.toLowerCase()}.json`, `{"vocab":${sorted(f.vocab)},\n"grammar":${sorted(f.grammar)},\n"kanji":${sorted(f.kanji)}}\n`)
}
const { LEDGER, contentHash, ledgerProblem, lines, readLedger, storedItems } = await import('./stored.ts')
const ledger = readLedger()
for (const l of LEVELS) {
  const f = checked.get(l)!
  for (const v of words) if (v.level === l && !f.vocab[v.id]) for (const t of ['m', 'cx', 'sy', 'odd', 'kanjiword', 'odk', 'kz', 'cz']) need.add(`${t}:${v.id}`)
  for (const x of storedItems(l, f)) {
    if (touched.has(x.key)) ledger[x.key] = contentHash(x)
    // A lesson with other words than before, or a sentence that was changed: read again.
    else if (ledgerProblem(x, ledger)) need.add(x.key.replace(/^k[rw]:/, 'kanjiword:'))
  }
}

writeFileSync(LEDGER, `${lines(ledger)}\n`)
mkdirSync('.judge', { recursive: true })
writeFileSync('.judge/need.json', JSON.stringify([...need].sort(), null, 1))
const n: Record<string, number> = {}
for (const k of need) n[k.split(':')[0]] = (n[k.split(':')[0]] ?? 0) + 1
console.log(`shorter: ${touched.size}`, 'to judge:', need.size, JSON.stringify(n))
