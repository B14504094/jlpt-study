// Splits the screenshots (scripts/review/out/shots, made by screenshots.ts) into units for the reviewers who look at
// them: a few screens each, all 12 variants of every screen. Writes out/units/shots-NN.brief.md and the verify briefs.
// Run after screenshots.ts: npx tsx scripts/review/shots-plan.ts < /dev/null
import { readFileSync } from 'node:fs'
import { existsSync, join, OUT, readJson, ROOT, writeOut } from './lib.ts'

const PER_UNIT = 6
const index = readJson<{ shots: { id: string; route: string; state: string }[]; variants: any }>(join(OUT, 'shots', 'index.json'))
const variants = ['zh-Hant', 'en'].flatMap((l) => ['light', 'dark'].flatMap((t) => [375, 768, 1280].map((w) => `${l}-${t}-${w}`)))
const tpl = (name: string) => readFileSync(join(ROOT, 'scripts/review/briefs', `${name}.md`), 'utf8')
const fill = (text: string, vars: Record<string, string | number>) => text.replace(/\{\{(\w+)\}\}/g, (_, k) => (k in vars ? String(vars[k]) : `{{${k}}}`))

const ids: { id: string; images: number }[] = []
let missing = 0
for (let i = 0, n = 1; i < index.shots.length; i += PER_UNIT, n++) {
  const shots = index.shots.slice(i, i + PER_UNIT)
  const id = `shots-${String(n).padStart(2, '0')}`
  let images = 0
  for (const s of shots) for (const v of variants) existsSync(join(OUT, 'shots', v, `${s.id}.png`)) ? images++ : missing++
  writeOut(`units/${id}.brief.md`, fill(tpl('shots'), {
    id,
    part: `${n} of ${Math.ceil(index.shots.length / PER_UNIT)}`,
    images,
    screens: shots.map((s) => `- \`${s.id}\`: route \`${s.route}\`. ${s.state}`).join('\n'),
  }))
  writeOut(`units/verify-${id}.brief.md`, fill(tpl('verify-shots'), { id }))
  ids.push({ id, images })
}
writeOut('shots-units.json', ids)
console.log(`${index.shots.length} screens x ${variants.length} variants = ${ids.reduce((n, u) => n + u.images, 0)} images in ${ids.length} units (${missing} images missing)`)
