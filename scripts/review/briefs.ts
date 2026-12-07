// Writes one brief per review unit (scripts/review/out/units/<id>.brief.md) from the templates in
// scripts/review/briefs/, adds the site-wide units (guide, study paths, interface text, licences, originality, code),
// draws the originality sample, and writes the work list the review workflow runs over (out/worklist.json).
// Run after plan.ts: npx tsx scripts/review/briefs.ts < /dev/null
import { readFileSync } from 'node:fs'
import { builtGrammar, builtVocab, join, LEVELS, OUT, readJson, ROOT, strip, writeOut } from './lib.ts'

const tpl = (name: string) => readFileSync(join(ROOT, 'scripts/review/briefs', `${name}.md`), 'utf8')
const fill = (text: string, vars: Record<string, string | number>) => text.replace(/\{\{(\w+)\}\}/g, (_, k) => (k in vars ? String(vars[k]) : `{{${k}}}`))
const footer = tpl('_footer')
const footerPart = (title: string) => {
  const m = footer.match(new RegExp(`\\n## ${title}[\\s\\S]*?(?=\\n## |$)`))
  if (!m) throw new Error(`footer section ${title}`)
  return m[0]
}

interface Unit { id: string; module: string; level: string; kind?: string; files: string[]; checked: number; unit: string; context?: string; levelfit?: string; extra?: any }
const units: Unit[] = readJson(join(OUT, 'units.json'))

// ---------- site-wide units ----------
const GLOBAL: (Unit & { brief: string; description: string; code?: boolean })[] = [
  { id: 'guide', module: 'guide', level: 'all', kind: 'full', files: [], checked: 0, unit: 'facts and pages', brief: 'guide', description: 'The JLPT guide for all five levels, the layout of the mock exams, and the kana foundations.' },
  { id: 'path', module: 'path', level: 'all', kind: 'full', files: [], checked: 0, unit: 'path steps', brief: 'path', description: 'The guided study paths of all five levels.' },
  { id: 'ui-text', module: 'ui-text', level: 'all', kind: 'full', files: [], checked: 0, unit: 'interface strings', brief: 'ui-text', description: 'Every interface string of the app in Traditional Chinese and English.' },
  { id: 'licensing', module: 'licensing', level: 'all', kind: 'full', files: [], checked: 0, unit: 'sources', brief: 'licensing', description: 'Credits and licences of every data source, font and package the site uses.' },
  { id: 'originality', module: 'originality', level: 'all', kind: 'full', files: [], checked: 0, unit: 'sentences searched', brief: 'originality', description: 'A spot check that the site\'s sentences and explanations are not copied from other sites or books.' },
  { id: 'code-ui', module: 'code', level: 'all', kind: 'full', files: [], checked: 0, unit: 'source files', brief: 'code-ui', description: 'The interface code: all components and pages.', code: true },
  { id: 'code-core', module: 'code', level: 'all', kind: 'full', files: [], checked: 0, unit: 'source files', brief: 'code-core', description: 'Build configuration, dependencies, storage, PWA, speech and the remaining library code.', code: true },
]
const steps = LEVELS.reduce((n, l) => n + readJson(join(ROOT, `content/path/${l.toLowerCase()}.json`)).stages.reduce((m: number, s: any) => m + (s.steps?.length ?? 0), 0), 0)
GLOBAL.find((u) => u.id === 'path')!.checked = steps
GLOBAL.find((u) => u.id === 'ui-text')!.checked = Object.keys(readJson(join(ROOT, 'src/i18n/en.json'))).length

// ---------- originality sample (seeded) ----------
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = rng(20261207)
const pick = <T,>(xs: T[], n: number): T[] => {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a.slice(0, n)
}
{
  const ja: any[] = []
  const en: any[] = []
  const points: any[] = []
  for (const level of LEVELS) {
    const lv = level.toLowerCase()
    const g = builtGrammar(level).points as any[]
    const gEx = g.flatMap((p) => p.examples.map((e: any) => ({ kind: 'grammar example', file: `content/grammar/${lv}/lesson-${String(p.lesson).padStart(2, '0')}.json`, id: p.id, text: e.ja })))
    const vEx = builtVocab(level).filter((v) => v.example?.ja).map((v) => ({ kind: 'vocabulary example', file: `src/data/vocab/${lv}.json`, id: v.id, text: v.example.ja }))
    const long = (x: any) => [...x.text].length >= 16
    ja.push(...pick(gEx.filter(long), 6), ...pick(vEx.filter(long), 4))
    const expl = g.flatMap((p) => String(p.explanation?.en ?? '').split(/(?<=[.!?])\s+/).filter((s) => s.split(' ').length >= 12).map((s) => ({ kind: 'grammar explanation (English)', file: `content/grammar/${lv}/lesson-${String(p.lesson).padStart(2, '0')}.json`, id: p.id, text: strip(s) })))
    en.push(...pick(expl, 3))
    points.push(...pick(g, 2).map((p) => ({ id: p.id, pattern: p.pattern, file: `content/grammar/${lv}/lesson-${String(p.lesson).padStart(2, '0')}.json` })))
  }
  const rd = units.filter((u) => u.module === 'reading' && u.kind === 'full').flatMap((u) => u.files.flatMap((f) => (readJson(join(ROOT, f)) as any[]).flatMap((p) => (p.paragraphs ?? p.text ?? []).flatMap((para: string) => strip(String(para)).split(/(?<=。)/).filter((s) => [...s].length >= 25).map((s) => ({ kind: 'reading passage sentence', file: f, id: p.id, text: s.trim() }))))))
  ja.push(...pick(rd, 12))
  const sample = { japanese: ja, english: en, explanationPoints: points }
  writeOut('samples/originality.json', sample)
  GLOBAL.find((u) => u.id === 'originality')!.checked = ja.length + en.length + points.length
  console.log(`originality sample: ${ja.length} Japanese sentences, ${en.length} English sentences, ${points.length} explanations`)
}

// ---------- briefs ----------
const README: Record<string, string> = {
  grammar: ' and lines 117–178 (grammar lessons)',
  checkpoint: ' and lines 179–230 (checkpoint file)',
  'word-formation': ' and lines 231–261 (word formation)',
  topics: ' and lines 271–358 (modules, topics)',
  kanji: ' and lines 359–385 (kanji)',
  reading: ' and lines 386–421 (reading)',
  listening: ' and lines 422–452 (listening)',
  vocab: ' and lines 76–116 (vocabulary batches)',
}
const NAMES: Record<string, string> = { grammar: 'Grammar', topics: 'Topic pages', reading: 'Reading', listening: 'Listening', checkpoint: 'Checkpoint test', 'word-formation': 'Word formation', vocab: 'Vocabulary', kanji: 'Kanji', guide: 'JLPT guide and foundations', path: 'Study paths', 'ui-text': 'Interface text', licensing: 'Credits and licences', originality: 'Originality', code: 'Code' }

function lists(u: Unit): string {
  if (!u.context && !u.levelfit) return ''
  let s = '\n## Lists from the automated checks\n\n'
  if (u.context && u.kind !== 'lists') s += `- \`${u.context}\`: ${u.extra?.contextCount} furigana readings in your files where a tokenizer (kuromoji) reads the sentence differently and its reading is also a real reading of the word. The flagged group is inside 【 】. Most are tokenizer mistakes; check each one in its sentence and report only those where the site is wrong.\n`
  if (u.context && u.kind === 'lists') s += `- \`${u.context}\`: the ${u.extra?.contextCount} flagged readings of this unit.\n`
  if (u.levelfit) s += `- \`${u.levelfit}\`: ${u.extra?.levelfitCount} sentences that contain a word listed two or more levels above ${u.level}. Decide for each whether it is a real level-fit problem. It is not one when the word is glossed or taught right there, is a name, is part of an easier compound that the tokenizer split (郵便局), or is commonly taught earlier than the list says.\n`
  return s
}

function description(u: Unit): string {
  const part = u.extra?.part && !String(u.extra.part).endsWith('/1') ? ` (part ${u.extra.part} of this module and level)` : ''
  if (u.kind === 'sample') return `A random 10 % sample of the ${u.extra?.total} ${u.module === 'vocab' ? 'words' : 'kanji'} of ${u.level}${part}: ${u.checked} entries${u.extra?.falseFriends ? ` (${u.extra.kanji} kanji and all ${u.extra.falseFriends} false-friend notes of the level)` : ''}. The owner's rule: if more than 3 % of a level's sample has errors, the whole level is read, so judge each entry carefully and count only real errors.`
  if (u.kind === 'rest') return `The sample of this level had too many errors, so the whole level is being read. This is ${u.checked} more ${u.module === 'vocab' ? 'words' : 'kanji'} of ${u.level}${part}.`
  if (u.kind === 'lists') return `Follow-up of the automated reading check for the ${u.module === 'vocab' ? 'vocabulary example sentences' : 'kanji notes'} of ${u.level}${part}: ${u.checked} flagged places.`
  return `${NAMES[u.module]} of ${u.level}${part}: ${u.checked} ${u.unit}.`
}

const all: Unit[] = [...units, ...GLOBAL]
for (const u of all) {
  const g = GLOBAL.find((x) => x.id === u.id)
  const vars = {
    id: u.id,
    module: u.module,
    level: u.level,
    checked: u.checked,
    title: `${NAMES[u.module]}, ${u.level === 'all' ? 'all levels' : u.level}`,
    description: g ? g.description : description(u),
    files: u.files.length ? 'Files to read in full:\n' + u.files.map((f) => `- \`${f}\``).join('\n') : '',
    readme: README[u.module] ?? '',
    titles: u.extra?.titles ?? '',
    what: u.module === 'vocab' ? 'vocabulary example sentences' : 'kanji notes',
    lists: lists(u),
    checkedHint: g ? 'count them as you go: for example strings, facts, sources or files' : `${u.checked} if you read all of them`,
  }
  let body: string
  if (g) {
    const head = g.code ? tpl('_header').replace(/How these files are written[\s\S]*$/, '').replace('Read your unit the way three people would: a professional Japanese teacher, a native Taiwanese editor, and a JLPT test-item writer.', 'Other reviewers read the content; you review the code.') : tpl('_header').replace(/How these files are written[\s\S]*$/, 'Japanese text in content files uses furigana markup `{漢字|かんじ}`: the reading belongs to exactly the characters inside the braces.\n')
    body = head + tpl(g.brief) + (g.code ? '' : footerPart('Tools') + footerPart('Already known: do not report these again')) + footerPart('Severity') + footerPart('Output')
  } else {
    const mod = u.kind === 'lists' ? 'lists' : u.module
    body = tpl('_header') + tpl(mod) + '{{lists}}' + footerPart('Tools') + footerPart('Already known: do not report these again') + footerPart('Severity') + footerPart('Output')
  }
  const text = fill(body, vars)
  const left = text.match(/\{\{\w+\}\}/)
  if (left) throw new Error(`${u.id}: unfilled ${left[0]}`)
  writeOut(`units/${u.id}.brief.md`, text)
  writeOut(`units/verify-${u.id}.brief.md`, fill(tpl('verify'), { id: u.id }))
}

// ---------- work list for the workflow ----------
const slim = (u: Unit) => ({ id: u.id, module: u.module, level: u.level, kind: u.kind, checked: u.checked })
const groups = LEVELS.flatMap((level) => ['vocab', 'kanji'].map((module) => ({
  id: `${module}-${level}`,
  sample: all.filter((u) => u.module === module && u.level === level && u.kind === 'sample').map(slim),
  rest: all.filter((u) => u.module === module && u.level === level && u.kind === 'rest').map(slim),
})))
const plain = all.filter((u) => u.kind === 'full' || u.kind === 'lists').map(slim)
writeOut('worklist.json', { plain, groups })
console.log(`${all.length} briefs; work list: ${plain.length} units read in full, ${groups.reduce((n, g) => n + g.sample.length, 0)} sample units, ${groups.reduce((n, g) => n + g.rest.length, 0)} units held back for levels whose sample fails`)
