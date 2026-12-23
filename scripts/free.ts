/**
 * Marks the questions a reader of Chinese can answer without any Japanese (`free` in src/data/checked), which are not
 * asked in that profile. Run it after scripts/judge/apply.ts or a change of words; `npm run validate` checks the marks.
 *   npm run data:free
 */
import { writeFileSync } from 'node:fs'
import { LEVELS } from '../src/data/schema.ts'
import { CHECKED, checkedText, readChecked } from './judge/stored.ts'
import { freeMarks, storeMarks } from './lib/freeMarks.ts'
import { levelFiles } from '../tests/helpers.ts'

const files = new Map(LEVELS.map((l) => [l, levelFiles(l)] as const))
const checked = readChecked()
for (const l of LEVELS) {
  const f = checked.get(l)!
  const n = storeMarks(f, freeMarks(l, files, f))
  writeFileSync(CHECKED(l), checkedText(f))
  console.log(`${l}: ${n} words, patterns and kanji with a free question`)
}
