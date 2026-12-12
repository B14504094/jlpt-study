src = open('.judge/tests1.py', encoding='utf-8').read().split('# ---------- checkpoint ----------')[0]
exec(src)
edit('scripts/judge/verdicts.ts',
 ("  const file = join('.judge', set, `${batch}.${judge}.txt`)\n",
  "  const file = join('.judge', set, `${batch}.${oneJudge(set) ? 'C' : judge}.txt`)\n"),
 ("export function readVerdicts(",
  "/** A third reading (`third1`, `third2` …) of options two judges passed: one fresh judge, C, whose word is enough to drop one. */\nexport const oneJudge = (set: string) => set.startsWith('third')\n\nexport function readVerdicts("))
edit('scripts/judge/sets.ts',
 ("function judgedSoFar(type: string): Map<string, { seen: Set<string>; bad: Set<string> }> {\n",
  "function judgedSoFar(type: string, sets: (set: string) => boolean = () => true): Map<string, { seen: Set<string>; bad: Set<string> }> {\n"),
 ("for (const set of readdirSync('.judge').filter((d) => existsSync(`.judge/${d}/rows.json`))) {",
  "for (const set of readdirSync('.judge').filter((d) => sets(d) && existsSync(`.judge/${d}/rows.json`))) {"),
 ("  if (set.startsWith('again')) return again(set)\n",
  "  if (set.startsWith('again')) return again(set)\n  if (set.startsWith('third')) return third()\n"),
 ("// ---------- words ----------\n",
  """// ---------- words ----------

/**
 * Every sentence option still in use that no third judge has read: the two judges each miss a few. Some spare
 * survivors go along, so that a word keeps enough options when one is dropped. Nothing left means all were read.
 */
export function third(): Row[] {
  const out: Row[] = []
  const before = judgedSoFar('cx')
  const read = judgedSoFar('cx', oneJudge)
  for (const l of LEVELS) {
    const stored = checkedFile(l).vocab
    for (const v of files.get(l)!.vocab) {
      const now = stored[v.id]?.cx
      const s = C.contextSentence(v)
      const x = before.get(`cx:${v.id}`)
      if (!now || !s || !x || now.every((id) => read.get(`cx:${v.id}`)?.seen.has(id))) continue
      const spare = [...x.seen].filter((id) => !x.bad.has(id) && !now.includes(id) && !C.neverInContext(byId.get(id)!))
      const w = [...now, ...spare].slice(0, 6).map((id) => byId.get(id)!)
      out.push({ key: `cx:${v.id}`, type: 'cx', level: l, q: P(s), a: v.word, w: w.map((o) => o.word), line: `${P(s)} ✔ ${shown(v)} ✘ ${opts(w.map((o) => o.word))}`, data: w.map((o) => o.id) })
    }
  }
  return out
}
"""),
 ("import { lettersOf, load, readVerdicts, type Index }","import { lettersOf, load, oneJudge, readVerdicts, type Index }"))
