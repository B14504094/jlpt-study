src = open('.judge/tests1.py', encoding='utf-8').read().split('# ---------- checkpoint ----------')[0]
exec(src)
S='scripts/judge/stored.ts'
span(S, "/** The questions made from written sentences that the option sets allow. */", "export const readChecked", '''/** The questions made from written sentences that the option sets allow, as `derived()` lists them for the judges. */
export function storedDerived(checked: ReadonlyMap<Level, CheckedFile>): Stored[] {
  const out: Stored[] = []
  for (const [level, file] of checked) {
    const d = files.get(level)!
    for (const v of d.vocab) {
      const z = file.vocab[v.id]?.cz
      if (z) out.push({ key: `cz:${v.id}`, level, q: P(z.s), a: v.reading, w: z.accept ?? [], exact: true })
    }
    for (const p of d.grammar) {
      const s = file.grammar[p.id]
      if (!s) continue
      const gone = (key: string) => out.push({ key, level, q: 'a sentence that is not there any more', a: '', w: [] })
      for (const [at, t] of Object.entries(s.typed ?? {})) {
        const f = p.fill[Number(at)]
        const q = f && typedClozeWith(p, f, t.base)
        if (q) out.push({ key: `typed:${p.id}:${at}`, level, q: `${P(f.furigana)} ${P(t.base)}`, a: q.reading, w: t.accept ?? [], exact: true })
        else gone(`typed:${p.id}:${at}`)
      }
      for (const [at, n] of Object.entries(s.spot ?? {})) {
        const f = p.fill[Number(at)]
        const q = f && n.length === 1 && spotWith(p, f, f.options[n[0]])
        if (q) out.push({ key: `spot:${p.id}:${at}`, level, q: q.parts.map(P).join('|'), a: `${q.answer}|${P(q.fix)}`, w: [] })
        else gone(`spot:${p.id}:${at}`)
      }
      for (const [at, r] of Object.entries(s.rewrite ?? {})) {
        const from = pointSentences(p).find((x) => x.key === `${p.id} ${at}`)
        const v = word(r.v)
        const c = drillable(v, 'verb')
        const q = from && c && transformQuestion(from, r.t as TransformTarget, { v, c })
        if (q) out.push({ key: `rewrite:${p.id}:${at}`, level, q: `${P(from.markup)} ${r.t}`, a: `${q.reading}|${(q.accept ?? []).join('|')}`, w: [] })
        else gone(`rewrite:${p.id}:${at}`)
      }
    }
  }
  return out
}

/**
 * The rule of the question bank: every question the app can ask was passed by two judges as it is now, with no
 * option they did not pass. Conjugation and verb-group questions are made by rule, and judged by rule.
 */
export function judgedProblems(): string[] {
  const out: string[] = []
  const checked = readChecked()
  const ledgers = readLedgers()
  const all = [...storedAuthored(checked), ...storedDerived(checked), ...LEVELS.flatMap((l) => storedItems(l, checked.get(l)!))]
  for (const x of all) {
    const p = ledgerProblem(x, ledgers.get(x.level)!)
    if (p) out.push(`judged: ${x.key} ${p} (${x.q.slice(0, 40)}): judge it again (scripts/judge)`)
    else if (!x.exact && !/^(order|spot|rewrite|mp)/.test(x.key) && (x.key.startsWith('odd') ? x.w.length < 3 : x.w.length < 2)) out.push(`judged: ${x.key} has too few wrong options`)
  }
  const keys = new Set(all.map((x) => x.key))
  for (const [l, led] of ledgers) for (const k of Object.keys(led)) if (!keys.has(k)) out.push(`judged: content/judged/${l.toLowerCase()}.json lists ${k}, which is not a question (run scripts/judge/apply.ts)`)
  const passed = new Set(readJson<string[]>(FORMS, []))
  for (const k of formKeys()) if (!passed.has(k)) out.push(`judged: ${k} was never passed by two judges`)
  return out
}

/** The keys of every conjugation and group question the rules can make. */
export const formKeys = () => new Set(forms().flatMap((r) => (r.type === 'group' ? r.w.map((w) => `group:${r.key.split(':')[1]}:${w}`) : r.type === 'conj' ? [r.key.split(':').slice(0, -1).join(':')] : [])))

''')
edit(S,
 ("import { kanjiMeaning } from '../../src/lib/kanjiDrill.ts'\n","import { drillable } from '../../src/lib/conjDrill.ts'\nimport { kanjiMeaning } from '../../src/lib/kanjiDrill.ts'\nimport { pointSentences, spotWith, transformQuestion, typedClozeWith, type TransformTarget } from '../../src/lib/practiceGen.ts'\n"),
 ("authored, both, byId, derived, files, gloss,","authored, both, byId, files, forms, gloss,"),
 ("export const readJson","export const FORMS = 'content/judged/forms.json'\nexport const readJson"))
edit('scripts/judge/apply.ts',
 ("import { authored, controlRows, derived, type Row }","import { authored, controlRows, type Row }"),
 ("import { CHECKED, LEDGER, ","import { CHECKED, FORMS, LEDGER, "),
 ("storedDerived(checked, made)","storedDerived(checked)"),
 ("const made = derived()\n",""),
 ("const formFile = 'content/judged/forms.json'\n",""),
 ("writeFileSync(formFile,","writeFileSync(FORMS,"))
