import { readFileSync } from 'node:fs'
import { files, byId } from '../scripts/judge/sets.ts'
const kana = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96)).replace(/[.\-‐―〜].*$/, '')
const ks = new Map([...files.values()].flatMap((f) => f.kanji.map((k: any) => [k.char ?? k.kanji ?? k.literal, k] as const)))
const words = new Map<string, string[]>()
for (const v of byId.values()) words.set(v.word, [...(words.get(v.word) ?? []), `${v.reading} ${v.meanings.en.join('; ')}`])
const readings = (c: string) => { const k: any = ks.get(c); return k ? [...(k.on ?? k.onyomi ?? []), ...(k.kun ?? k.kunyomi ?? [])].map((r: any) => kana(typeof r === 'string' ? r : r.reading ?? r.kana ?? '')) : [] }
console.log(Object.keys([...files.values()][0].kanji[0]).join(), readings('食'))
let n = 0
for (const r of JSON.parse(readFileSync('.judge/kanji/rows.json', 'utf8')) as any[]) {
  if (r.type !== 'kf') continue
  const m = /^(.*?)\[(.*?)\] (.*?) ✔ (.) /.exec(r.line)
  if (!m) { console.log('?', r.line); continue }
  const [, word, read, mean, ans] = m
  for (const w of r.w as string[]) {
    n++
    const made = word.replace('〇', w)
    const hit = words.get(made)
    const i = word.indexOf('〇'), before = word.slice(0, i), after = word.slice(i + 1)
    const kb = /^[ぁ-ん]*$/.test(before) ? before : undefined, ka = /^[ぁ-ん]*$/.test(after) ? after : undefined
    // the reading of the gap, when the rest is kana; else the option's reading anywhere at the right end
    const gap = kb !== undefined && ka !== undefined ? read.slice(kb.length, read.length - ka.length) : undefined
    const same = readings(w).some((x) => x && (gap !== undefined ? x === gap : !after ? read.endsWith(x) && x.length > 1 : !before ? read.startsWith(x) && x.length > 1 : false))
    if (hit || same) console.log(hit ? 'WORD' : 'read', `${word}[${read}] ${mean} ✔${ans} ✘${w}`, hit ? `${made}: ${hit.join(' / ')}`.slice(0, 120) : '')
  }
}
console.log(n)
