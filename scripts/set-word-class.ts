/**
 * npm run data:class [-- n5 n4 …]
 *
 * Applies the labels decided in content/vocab/labels.json and (re)derives
 * `verbGroup` and `adjType` from the part of speech for every entry of
 * content/vocab/<level>/base.json (all levels when none is given).
 * `data:import` already does this for new imports; run this after editing
 * `pos` by hand, then `npm run data:merge -- <level>`.
 */
import { join } from 'node:path'
import { CONTENT, existsSync, lower, parseLevel, readJson, writeJson } from './lib/paths.ts'
import type { BaseWord } from './import-vocab.ts'
import { LEVELS } from '../src/data/schema.ts'
import { labelled, readLabels } from './lib/labels.ts'
import { withWordClass, wordClassProblems } from '../src/lib/wordClass.ts'

const args = process.argv.slice(2)
const levels = args.length ? args.map(parseLevel) : [...LEVELS]
const labels = readLabels()
let problems = 0

for (const level of levels) {
  const file = join(CONTENT, 'vocab', lower(level), 'base.json')
  if (!existsSync(file)) continue
  const before = readJson<BaseWord[]>(file)
  const after = before.map((w) => withWordClass({ ...w, pos: labelled(w, labels) }))
  const changed = after.filter((w, i) => JSON.stringify(w) !== JSON.stringify(before[i])).length
  for (const w of after) {
    for (const p of wordClassProblems(w)) {
      problems++
      console.error(`${w.id} ${w.word}: ${p}`)
    }
  }
  writeJson(file, after)
  const verbs = after.filter((w) => w.verbGroup !== undefined)
  const count = (g: number) => verbs.filter((w) => w.verbGroup === g).length
  console.log(
    `${level}: ${after.length} words, ${changed} updated — verbs: group 1 ${count(1)}, group 2 ${count(2)}, group 3 ${count(3)}; ` +
      `adjectives: い ${after.filter((w) => w.adjType === 'i').length}, な ${after.filter((w) => w.adjType === 'na').length}`,
  )
}

if (problems) {
  console.error(`\n✗ ${problems} problem(s): fix "pos" in base.json (and content/vocab/overrides.json) and run again`)
  process.exit(1)
}
