// UI strings: both languages have the same keys and placeholders, nothing is left in the wrong language,
// every key the code asks for exists, and no learner-visible text is hard-coded in the components.
// Run: npx tsx scripts/review/i18n.ts < /dev/null
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { readJson, ROOT, writeOut } from './lib.ts'

const en = readJson<Record<string, string>>(join(ROOT, 'src/i18n/en.json'))
const zh = readJson<Record<string, string>>(join(ROOT, 'src/i18n/zh-Hant.json'))
const problems: { kind: string; key: string; detail: string }[] = []
const add = (kind: string, key: string, detail: string) => problems.push({ kind, key, detail })

for (const k of Object.keys(en)) if (!(k in zh)) add('missing-zh', k, en[k])
for (const k of Object.keys(zh)) if (!(k in en)) add('missing-en', k, zh[k])
const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',')
// Names, codes and Japanese terms that are right to leave in Latin letters inside Chinese text.
const LATIN_OK = /\b(JLPT|N[1-5]|PWA|JSON|SRS|SM-2|GitHub|JMdict|KANJIDIC2?|KanjiVG|EDRDG|CC|BY|SA|MIT|OK|TTS|Anki|App|Wi-Fi|PDF|Chrome|Safari|iOS|Android|Edge|Web|Speech|API|ID|URL|romaji|Jamie|Sinclair|Jonathan|Waller|Ulrich|Apel|Jim|Breen|tanos|co|uk|open|anki|jlpt|decks|jmdict|simplified|Noto|Sans|JP|TC|SIL|OFL|Open|Font|License|Electronic|Dictionary|Research|and|Development|Group|x|vs|Enter|Tab|Esc|Space|Shift)\b/g
for (const k of Object.keys(en)) {
  if (!(k in zh)) continue
  if (vars(en[k]) !== vars(zh[k])) add('placeholders-differ', k, `en {${vars(en[k])}} / zh {${vars(zh[k])}}`)
  const latin = zh[k].replace(/\{\w+\}/g, '').replace(LATIN_OK, '').match(/[A-Za-z]{3,}(?: [A-Za-z]+)*/g)
  if (latin) add('latin-in-zh', k, `${latin.join(' | ')} :: ${zh[k]}`)
  if (/[一-鿿]/.test(en[k].replace(/[「」『』]/g, '')) && !/[぀-ヿ]/.test(en[k])) add('chinese-in-en?', k, en[k])
  if (en[k] === zh[k] && /[A-Za-z]{3}/.test(en[k])) add('same-in-both', k, en[k])
  if (!zh[k].trim() || !en[k].trim()) add('empty', k, '')
  if (/[一-鿿][,?!:;]|[,?!;][一-鿿]/.test(zh[k])) add('half-width-punctuation-zh', k, zh[k])
  if (/\s{2,}|^\s|\s$/.test(en[k]) || /\s{2,}|^\s|\s$/.test(zh[k])) add('stray-space', k, JSON.stringify([en[k], zh[k]]))
}

// keys used in the code
const files: string[] = []
const walk = (dir: string) => {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) {
      if (name !== 'data' && name !== 'i18n') walk(full)
    } else if (/\.tsx?$/.test(name)) files.push(full)
  }
}
walk(join(ROOT, 'src'))
const source = files.map((f) => ({ f: relative(ROOT, f).replace(/\\/g, '/'), text: readFileSync(f, 'utf8') }))
const all = source.map((s) => s.text).join('\n')
const literals = new Set([...all.matchAll(/['"`]([a-zA-Z][\w-]*(?:\.[\w-]+)+)['"`]/g)].map((m) => m[1]))
const templates = [...all.matchAll(/`([\w.-]*\$\{[^`]+)`/g)]
  .map((m) => m[1])
  .filter((t) => /^[\w$][\w.${}\[\]?!'" |-]*$/.test(t.replace(/\$\{[^}]+\}/g, 'X')) && t.includes('.'))
  .map((t) => new RegExp('^' + t.replace(/[.*+?^()|[\]\\]/g, '\\$&').replace(/\$\{[^}]+\}/g, '[\\w-]+') + '$'))
for (const k of literals) {
  // a literal that looks like a key of an existing namespace but is not defined
  const ns = k.split('.')[0]
  if (!(k in en) && Object.keys(en).some((x) => x.startsWith(ns + '.')) && !/\.(ts|tsx|json|css|png|svg|js)$/.test(k)) add('used-but-undefined?', k, '')
}
for (const k of Object.keys(en)) {
  if (!literals.has(k) && !templates.some((re) => re.test(k))) add('unused?', k, en[k])
}

// hard-coded text in components
for (const s of source) {
  if (!s.f.endsWith('.tsx')) continue
  s.text.split('\n').forEach((line, i) => {
    const code = line.replace(/\/\/.*$/, '').replace(/\{\/\*.*?\*\/\}/g, '')
    const cjk = code.match(/[぀-ヿ一-鿿][^'"`<>{}]*/)
    if (cjk && !/^\s*(\/\/|\*)/.test(line)) add('hard-coded-cjk', `${s.f}:${i + 1}`, line.trim().slice(0, 140))
    const text = code.match(/>\s*([A-Z][a-z]+(?: [A-Za-z]+)+[.!?]?)\s*</)
    if (text) add('hard-coded-english', `${s.f}:${i + 1}`, text[1])
    const attr = code.match(/\b(?:aria-label|title|placeholder|alt)="([^"{}]*[A-Za-z]{3}[^"{}]*)"/)
    if (attr) add('hard-coded-attribute', `${s.f}:${i + 1}`, attr[0])
  })
}

const byKind = new Map<string, number>()
for (const p of problems) byKind.set(p.kind, (byKind.get(p.kind) ?? 0) + 1)
console.log(`keys: en ${Object.keys(en).length}, zh-Hant ${Object.keys(zh).length}`)
for (const [k, n] of byKind) console.log(k.padEnd(28), n)
for (const p of problems) if (!/unused\?/.test(p.kind)) console.log(`  [${p.kind}] ${p.key} :: ${p.detail.slice(0, 150)}`)
console.log('unused?:', problems.filter((p) => p.kind === 'unused?').map((p) => p.key).join(', '))
writeOut('i18n.json', { en: Object.keys(en).length, zh: Object.keys(zh).length, problems })
