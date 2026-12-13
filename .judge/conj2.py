src = open('.judge/tests1.py', encoding='utf-8').read().split('# ---------- checkpoint ----------')[0]
exec(src)
# 1. words that are not verbs / adjectives, and groups that can be argued about
edit('src/lib/conjDrill.ts',
 ("/** Verbs whose ます-form is also the ます-form of another verb,",
"""/**
 * Entries the dictionary marks with する or な that are not used as a verb or an adjective of their own (原因する, 冒険な):
 * the judges would not accept them, so nothing is asked about how they conjugate.
 */
const NOT_INFLECTED: ReadonlySet<string> = new Set(
  (
    '申し訳 原因 科学 結果 予算 免許 便り 一言 障害 装置 損害 注 私用 着替え かっこ 遠足 送別 娯楽 概論 専制 定年 在庫 殺人 教訓 特産 ' +
    '自主 交互 騒動 一目 独創 究極 立方 一別 共和 封建 覆面 違いない 楽しみ クラシック 冒険 疑問 異 密 アウト 不足 ご苦労様 人柄 ' +
    'イコール ぺこぺこ 安静 謙遜 倹約 未練 粉々 台無し ネガ 閉口 むら'
  ).split(' '),
)

/**
 * Words whose group is not one clear answer: kana that is also a verb of the other group (いる: 居る / 要る), verbs used in
 * two ways (得る, 愛する), the honorific verbs (いらっしゃいます) and 同じ.
 */
const GROUP_UNSURE: ReadonlySet<string> = new Set(['いる', 'ふける', 'あせる', '得る', '愛する', 'いらっしゃる', 'なさる', 'くださる', 'おっしゃる', '同じ'])

/** Can "which group (or type) is this word?" be asked? 〜ずる verbs (応ずる) are サ変 verbs in their own way. */
export const groupAskable = (c: Conjugable): boolean => !c.reading.endsWith('ずる') && !GROUP_UNSURE.has(c.word)

/** Verbs whose ます-form is also the ます-form of another verb,"""),
 ("  if (v.word.includes('〜') || DUAL_CLASS.has(v.word)) return undefined\n", "  if (v.word.includes('〜') || DUAL_CLASS.has(v.word) || NOT_INFLECTED.has(v.word)) return undefined\n"),
 ("""  // 〜ずる verbs (応ずる) are サ変 verbs in their own way; the group rules do not explain them.
  if (c.reading.endsWith('ずる')) return undefined
  return {""", """  if (!groupAskable(c)) return undefined
  return {"""))
edit('src/lib/conjLessons.ts',
 ("  // 〜ずる verbs follow neither rule cleanly; noun + する is Group 3 like する itself.\n  const usable = pool.filter((w) => !w.c.reading.endsWith('ずる'))\n",
  "  // Every word shown must have one clear group; noun + する is Group 3 like する itself.\n  const usable = pool.filter((w) => groupAskable(w.c))\n"))
# 2. ledger per judged conjugation
edit('scripts/judge/sets.ts',
 (re.compile(r"all\.filter\(\(v\) => drillable\(v, 'verb'\)\?\.group === g\)\.map\(\(v\) => drillable\(v, 'verb'\)!\)"), "all.map((v) => drillable(v, 'verb')).filter((c) => c?.group === g && groupAskable(c)).map((c) => c!)"),
 ("filter((c) => c?.group === t)\n", "filter((c) => c?.group === t && groupAskable(c))\n"))
edit('scripts/judge/apply.ts',
 ("/** Conjugation and verb-group rows, which are rules in code: passed or not. */\nconst forms = new Map<string, boolean>()",
  """/**
 * Conjugation and verb-group rows, which are rules in code: the words that passed, and per judged conjugation
 * (`conj:<class>:<form>=<word>`) its fingerprint with the options that passed.
 */
const formLedger: Ledger = {}"""),
 ("      for (const w of r.w) forms.set(`group:${id}:${w}`, !ans && !out.some((f) => f === w))\n",
  "      for (const w of r.w) if (!ans && !out.includes(w)) formLedger[`group:${id}:${w}`] = ''\n"),
 ("""      const key = r.key.split(':').slice(0, -1).join(':')
      forms.set(key, bothOk && forms.get(key) !== false)
      if (!bothOk) fail()
      return""", """      // A flagged option may not be made any more; `npm run validate` compares with what the rules make now.
      if (!ans) formLedger[formKey(r)] = fingerprint({ q: r.q, a: r.a, w: r.w.filter((_, i) => !flagged.has(LETTERS[i])) })
      if (!bothOk) fail()
      return"""),
 (re.compile(r"if \(forms\.size\) writeFileSync\(FORMS.*\n"), lambda m: "if (Object.keys(formLedger).length) writeFileSync(FORMS, `${lines(formLedger)}\\n`)\n"),
 ("import { CHECKED, FORMS, LEDGER, fingerprint,", "import { CHECKED, FORMS, LEDGER, fingerprint, formKey,"),
 ("type Stored } from './stored.ts'", "type Ledger, type Stored } from './stored.ts'"),
)
edit('scripts/judge/stored.ts',
 ("""  const passed = new Set(readJson<string[]>(FORMS, []))
  for (const k of formKeys()) if (!passed.has(k)) out.push(`judged: ${k} was never passed by two judges`)
  return out
}
""", """  return [...out, ...formProblems()]
}

/** A judged conjugation in the ledger: its class and form, and the word that stood for them. */
export const formKey = (r: Row) => `${r.key.split(':').slice(0, -1).join(':')}=${r.q.split(' ')[0]}`

/** Conjugation and group questions the rules make that were not passed, or not with these options. */
export function formProblems(ledger: Ledger = readJson<Ledger>(FORMS, {})): string[] {
  const out: string[] = []
  for (const r of forms()) {
    if (r.type === 'group') for (const w of r.w) if (ledger[`group:${r.key.split(':')[1]}:${w}`] === undefined) out.push(`judged: group:${r.key.split(':')[1]}:${w} was never passed by two judges`)
    if (r.type !== 'conj') continue
    const p = ledgerProblem({ key: formKey(r), level: 'N5', q: r.q, a: r.a, w: r.w }, ledger)
    if (p) out.push(`judged: ${formKey(r)} ${p}`)
  }
  return out
}
"""),
 (re.compile(r"/\*\* The keys of every conjugation and group question the rules can make\. \*/\nexport const formKeys = .*\n\n"), ""))
edit('tests/judged.ts',
 ("new Set(JSON.parse(readFileSync('content/judged/forms.json', 'utf8')) as string[])",
  "new Set(Object.keys(JSON.parse(readFileSync('content/judged/forms.json', 'utf8')) as Record<string, string>).map((k) => k.split('=')[0]))"))
