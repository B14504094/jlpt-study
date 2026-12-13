import sys
sys.path.insert(0,r'C:\Users\jacky\AppData\Local\Temp\claude\s\776848012360\scratchpad\py')
from edit import edit
edit('scripts/judge/sets.ts',[
("/** Questions with a second right answer, mixed into","""/** Building a kanji from its parts: wrong tiles that are nowhere in the kanji, not even inside one of its parts. */
export function parts(): Row[] {
  const out: Row[] = []
  const own = dataFile<Record<string, string[]>>('kanjiParts.json')
  for (const l of LEVELS) {
    const d = files.get(l)!
    const easier = C.easierOf(files, l).flatMap((x) => x.kanji)
    for (const k of d.kanji) {
      const mine = own[k.char]
      if (!mine || mine.length < 2 || mine.length >= 6) continue
      const w = C.partCandidates(k.char, own, [...easier, ...d.kanji.filter((o) => o.lesson <= k.lesson)].map((o) => o.char), C.rngOf('parts' + k.id))
      out.push({ key: `parts:${k.id}`, type: 'parts', level: l, q: k.char, a: mine.join(' '), w, line: `${k.char} ✔ ${mine.join('＋')} ✘ ${opts(w)}` })
    }
  }
  return out
}

/** Questions with a second right answer, mixed into"""),
("    case 'derived':\n      return derived()\n","    case 'derived':\n      return derived()\n    case 'parts':\n      return parts()\n"),
("  add('typed', '', '', [], '「あした、","""  add('parts', '', '', [], '語 ✔ 言＋吾 ✘ a) 女  b) 口  c) 木  d) 金  e) 車  f) 田', 'b')
  add('parts', '', '', [], '時 ✔ 日＋寺 ✘ a) 金  b) 女  c) 寸  d) 車  e) 火  f) 糸', 'c')
  add('parts', '', '', [], '想 ✔ 相＋心 ✘ a) 目  b) 女  c) 口  d) 車  e) 火  f) 糸', 'a')
  add('typed', '', '', [], '「あした、"""),
])
edit('scripts/judge/candidates.ts',[
("// ---------- steps ----------\n","""const COMMON_PARTS = ['亻', '氵', '扌', '木', '口', '日', '月', '言', '女', '子', '土', '糸', '艹', '心', '火', '金', '目', '田', '力', '大', '小', '寸', '又', '貝', '門', '車', '馬', '食', '石', '耳']
/** Parts that look like each other: one is never a wrong tile for a kanji with the other. */
const LOOKS = ['口囗', '日曰目白', '土士', '人入亻八', '木朩禾', '月⺼肉', '礻衤示', '夂攵夊', '大犬太天', '丨亅｜', '卜ト⺊', '小⺌⺍', '己巳已', '刀力刂', '心忄㣺', '水氵氺', '手扌', '火灬', '食飠', '言訁', '糸糹', '王玉', '十一二三']
const twins = (c: string) => LOOKS.filter((g) => g.includes(c)).flatMap((g) => [...g])

/** Every component of a kanji in KanjiVG, however deep (raw/kanjivg, as for \\`npm run data:parts\\`). */
export function componentsOf(char: string): Set<string> {
  const file = `raw/kanjivg/kanji/${char.codePointAt(0)!.toString(16).padStart(5, '0')}.svg`
  const svg = existsSync(file) ? readFileSync(file, 'utf8') : ''
  return new Set([...svg.matchAll(/kvg:(?:element|original)="([^"]+)"/g)].map((m) => m[1]))
}

export function partCandidates(char: string, own: Record<string, string[]>, taught: readonly string[], rng: Rng): string[] {
  const inside = componentsOf(char)
  for (const c of [...inside, ...(own[char] ?? [])]) for (const x of [c, ...(own[c] ?? []), ...componentsOf(c), ...twins(c)]) inside.add(x)
  const out: string[] = []
  for (const p of [...shuffle([...new Set(taught.filter((c) => c !== char).flatMap((c) => own[c] ?? []))], rng), ...shuffle(COMMON_PARTS, rng)]) {
    if (out.length >= 7) break
    // A tile that itself contains a part of the kanji is as arguable as one inside it.
    if (p === char || out.includes(p) || inside.has(p) || [...componentsOf(p)].some((x) => (own[char] ?? []).includes(x)) || out.some((o) => twins(o).includes(p))) continue
    out.push(p)
  }
  return out
}

// ---------- steps ----------
"""),
("import { LEVELS, type GrammarPoint","import { existsSync, readFileSync } from 'node:fs'\nimport { LEVELS, type GrammarPoint"),
])
edit('scripts/judge/PROMPT.md',[("- **match** (a matching","- **parts** (build the kanji from its parts; ✔ the parts it is split into, ✘ tiles that are not part of it): flag a tile that can be seen anywhere in the kanji, also inside one of its parts, or that looks (almost) the same as one of them. ANS if the marked parts are not how the kanji is built.\n- **match** (a matching")])
edit('src/lib/checked.ts',[("  /** A word with the kanji left out, and kanji that do not complete it. */\n  fill?: { v: string; w: string[] }\n","  /** A word with the kanji left out, and kanji that do not complete it. */\n  fill?: { v: string; w: string[] }\n  /** Building it from parts: tiles that are nowhere in it. */\n  parts?: string[]\n"),
("  fill?: { id: string; word: string; reading: string; meaning: Localized; w: string[] }\n","  fill?: { id: string; word: string; reading: string; meaning: Localized; w: string[] }\n  parts?: string[]\n"),
("    ...(s.own && { own: s.own }),\n","    ...(s.own && { own: s.own }),\n    ...(s.parts && { parts: s.parts }),\n")])
edit('scripts/judge/apply.ts',[("    case 'pattern': {","""    case 'parts': {
      const w = keep(r.w, L, 4)
      if (!ans && w.length >= MIN_WRONG) kanjiOf(level, id).parts = w
      else fail()
      return
    }
    case 'pattern': {""")])
edit('scripts/judge/stored.ts',[("    if (s.fill) add(`kf:","    if (s.parts) add(`parts:${k.id}`, k.char, kanjiParts[k.char].join(' '), s.parts)\n    if (s.fill) add(`kf:"),
("const kanjiById =","const kanjiParts = readJson<Record<string, string[]>>('src/data/kanjiParts.json', {})\nconst kanjiById =")])
