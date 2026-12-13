src = open('.judge/tests1.py', encoding='utf-8').read().split('# ---------- checkpoint ----------')[0]
exec(src)
span('scripts/judge/apply.ts', "      // Other answers count when both judges give them;", "      passed.set(r.key, { ...r, w: shared })\n",
"""      // Other answers count when both judges give them; one judge's alone leaves the question open to argument, so it
      // is read again (`typed2`) with every answer listed. There each judge may strike one out (NO:…) or add one.
      const [box, name] = type === 'cz' ? [vocabOf(level, id), 'cz' as const] : [(grammarOf(level, id).typed ??= {}), at]
      const data = r.data as { base: string; s: string; en: string; zhHant: string; accept?: string[] }
      const flags = [...new Set([...A.flags, ...B.flags])]
      const no = new Set(flags.filter((f) => f.startsWith('NO:')).map((f) => f.slice(3)))
      const extra = [...new Set([...(data.accept ?? []), ...flags.filter((f) => !f.startsWith('NO:'))])].filter((x) => !no.has(x))
      const shared = data.accept ? extra : extra.filter((x) => A.flags.includes(x) && B.flags.includes(x))
      const stale = type === 'typed' && baseNow().get(r.key) !== data.base
      // More than this many right answers is an open question.
      if (ans || stale || shared.length !== extra.length || shared.length > 6) {
        delete (box as Record<string, unknown>)[name]
        return fail()
      }
      const accept = shared.length ? { accept: shared } : {}
      if (type === 'typed') grammarOf(level, id).typed![at] = { base: data.base, ...accept }
      else vocabOf(level, id).cz = { s: data.s, en: data.en, zhHant: data.zhHant, ...accept }
""")
edit('scripts/judge/apply.ts',
 ("function applyRow(", """/** The base word each typed blank shows today: one judged with another (かかる for 書かれました) does not count. */
let bases: Map<string, string> | undefined
const baseNow = () => (bases ??= new Map(derived().filter((r) => r.type === 'typed' && r.key.startsWith('typed')).map((r) => [r.key, (r.data as { base: string }).base])))

function applyRow("""),
 (re.compile(r"import \{ authored, byId, controlRows, files, type Row \}"), "import { authored, byId, controlRows, derived, files, type Row }"))
edit('scripts/judge/PROMPT.md',
 ("ANS if it is wrong or open-ended.\n", "ANS if it is wrong or open-ended. When several answers stand after ✔, separated by ・, the app will accept all of them: strike out one that is wrong there (grammar, meaning, or not a form of the word shown) as `NO:食べない`, and list any correct one that is missing.\n"))
