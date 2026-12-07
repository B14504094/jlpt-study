// Review helper: prints every form the engine builds for "word reading group" triples given on the command line,
// with isUsedForm applied the way the tables and drills apply it.
// Run: npx tsx scripts/review/conj-dump.ts 来る きたる 1 達する たっする 3 < /dev/null
import { conjugate, formsFor, isUsedForm, type ConjGroup } from '../../src/lib/conjugate.ts'

const a = process.argv.slice(2)
for (let i = 0; i + 2 < a.length; i += 3) {
  const [word, reading, g] = [a[i], a[i + 1], a[i + 2]]
  const group = (g === '1' || g === '2' || g === '3' ? Number(g) : g) as ConjGroup
  const cells = formsFor(group).map((f) => {
    const r = conjugate(word, reading, group, f)
    if (!r) return `${f}=null`
    const shown = isUsedForm(word, f) ? '' : ' [hidden]'
    const alt = r.alt.length ? ' / ' + r.alt.map((x) => `${x.word}(${x.reading})`).join(' / ') : ''
    return `${f}=${r.word}(${r.reading})${alt}${r.exception ? ' {' + r.exception + '}' : ''}${shown}`
  })
  console.log(`${word}(${reading}) [${g}]\n  ${cells.join('\n  ')}`)
}
