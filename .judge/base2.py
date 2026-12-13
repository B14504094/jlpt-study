src = open('.judge/tests1.py', encoding='utf-8').read().split('# ---------- checkpoint ----------')[0]
exec(src)
P='src/lib/practiceGen.ts'
edit(P, ("...cut('nai', 2), ", "...cut('nai', 2).flatMap((x) => [`${x}$`, `${x}ず`, `${x}ざる`, `${x}ねば`]), "),
 ("filter((f) => reading.startsWith(f) &&", "filter((f) => `${reading}$`.startsWith(f) &&"),
 (" * Worked out once per word.\n", " * `$` marks one that nothing may follow in the answer (払わ before ず). Worked out once per word.\n"))
edit('scripts/judge/sets.ts',
 ("import { acceptedOrders,", "import { readVerdicts, type Index } from './verdicts.ts'\nimport { acceptedOrders,"),
 ("    case 'derived':\n      return derived()\n", "    case 'derived':\n      return derived()\n    case 'typed2':\n      return typedAgain()\n"),
 ("export { files, byId,", """
/**
 * Typed blanks read a second time, with every answer the first judges wanted accepted listed after ✔ (・): those either
 * judge added to, and those whose base word was corrected since. One that was called wrong or open-ended is out.
 */
function typedAgain(): Row[] {
  const was = new Map((JSON.parse(readFileSync('.judge/derived/rows.json', 'utf8')) as Row[]).map((r) => [r.key, r.line]))
  const said = new Map<string, string[]>()
  for (const b of JSON.parse(readFileSync('.judge/derived/index.json', 'utf8')) as Index)
    for (const j of ['A', 'B']) {
      const v = readVerdicts('derived', j, b.batch)
      b.keys.forEach((k, i) => said.set(k, [...(said.get(k) ?? []), ...(v?.get(i + 1)?.flags ?? [])]))
    }
  return derived().flatMap((r) => {
    if (r.type !== 'typed') return []
    const flags = [...new Set(said.get(r.key) ?? [])]
    const same = was.get(r.key) === r.line
    if (same && (!flags.length || flags.includes('ANS'))) return []
    const answer = /✔ ([^(]*)/.exec(r.line)![1].trim()
    const accept = flags.filter((f) => f !== 'ANS' && f !== answer && f !== r.a)
    return [{ ...r, line: [r.line, ...accept].join('・'), data: { ...(r.data as object), accept } }]
  })
}
export { files, byId,"""))
