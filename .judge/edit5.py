import sys
sys.path.insert(0,r'C:\Users\jacky\AppData\Local\Temp\claude\s\776848012360\scratchpad\py')
from edit import edit
edit('src/lib/practiceGen.ts',[
("""/** Rewrite the marked verb at the end of a sentence into another form, typed. */
/** Words that tie""","""/** Words that tie"""),
("""export function transformTargets(""","""/** The forms the last verb of a sentence can be rewritten into at this step. */
export function transformTargets("""),
("""export function transformQuestion(s: BankSentence, t: TransformTarget, verbs: readonly { v: VocabItem; c: Conjugable }[]): TypeQuestion | undefined {
  const found = lastVerb(s.markup, verbs)
""","""/** Rewrite the marked verb at the end of a sentence (`verb`) into another form, typed. */
export function transformQuestion(s: BankSentence, t: TransformTarget, verb: { v: VocabItem; c: Conjugable }): TypeQuestion | undefined {
  const found = lastVerb(s.markup, [verb])
"""),
])
edit('src/lib/checked.ts',[
("""  /** Rewriting the last verb, by sentence (`fill 2`): the forms with one right answer. */
  rewrite: Record<string, string[]>
""","""  /** Rewriting the last verb, by sentence (`fill 2`): the verb's id and the form to write. */
  rewrite: Record<string, { v: string; t: string }>
"""),
("""  /** Typed cloze: a sentence with the word left out (furigana markup), its translation, and other answers accepted. */
  cz?: { s: string; en: string; zhHant: string; accept?: string[] }
""","""  /** Typed cloze: a sentence with the word left out (furigana markup), its translation, and other answers accepted. */
  cz?: { s: string; en: string; zhHant: string; accept?: string[] }
"""),
])
edit('scripts/judge/sets.ts',[
("import { acceptedOrders, hearables, minimalPairs } from '../../src/lib/practiceGen.ts'\n",
 "import { acceptedOrders, baseOfChoices, hearables, levelCtx, minimalPairs, pointSentences, spotChoices, spotWith, transformQuestion, transformTargets, typedClozeQuestion, lastVerb } from '../../src/lib/practiceGen.ts'\n"),
("/** Questions with a second right answer, mixed into","""// ---------- made from the written sentences ----------

/** Typed cloze, word cloze, error spotting and rewriting: made from the grammar exercises, so judged after those are fixed. */
export function derived(): Row[] {
  const out: Row[] = []
  for (const l of LEVELS) {
    const d = files.get(l)!
    const whole = levelCtx(d, C.easierOf(files, l))
    for (const p of d.grammar) {
      const ctx = C.ctxFor(files, l, 'grammar', p.lesson)
      const taught = C.taughtWords(ctx)
      p.fill.forEach((f, i) => {
        const base = baseOfChoices(f, taught)
        const t = typedClozeQuestion(p, f, base)
        if (t) out.push({ key: `typed:${p.id}:${i}`, type: 'typed', level: l, q: `${P(f.furigana)} ${P(base!)}`, a: t.reading, w: [], line: `${P(f.furigana)} ［${P(base!)} + ${P(p.pattern)}］ ${f.en}／${f.zhHant} ✔ ${P(t.answer!)}`, data: { base } })
        const wrongs = spotChoices(f)
        if (wrongs.length) {
          const n = wrongs[Math.floor(C.rngOf(`spot${p.id}${i}`)() * wrongs.length)]
          const s = spotWith(p, f, f.options[n])!
          out.push({ key: `spot:${p.id}:${i}`, type: 'spot', level: l, q: s.parts.map(P).join('|'), a: `${s.answer}|${P(s.fix)}`, w: [], line: `${s.parts.map((x, k) => `${k + 1}[${P(x)}]`).join(' ')} ✔ ${s.answer + 1} → ${P(s.fix)}`, data: n })
        }
      })
      for (const s of pointSentences(p)) {
        const at = s.key.slice(p.id.length + 1)
        for (const c of [ctx, whole]) {
          const verbs = C.verbsOf(C.taughtWords(c))
          const targets = transformTargets(s, c, verbs)
          if (!targets.length) continue
          const t = targets[Math.floor(C.rngOf(`rw${s.key}`)() * targets.length)]
          const verb = verbs.find((x) => x.v.id === lastVerb(s.markup, verbs)!.v.id)!
          const q = transformQuestion(s, t, verb)
          if (q) out.push({ key: `rewrite:${p.id}:${at}`, type: 'rewrite', level: l, q: `${P(s.markup)} ${t}`, a: `${q.reading}|${(q.accept ?? []).join('|')}`, w: [], line: `${P(s.markup)} 【${lastVerb(s.markup, [verb])!.shown}】→ ${q.target!.en} ✔ ${P(q.answer!)}`, data: { v: verb.v.id, t } })
          break
        }
      }
    }
    for (const v of d.vocab) {
      const z = C.wordCloze(v, C.ctxFor(files, l, 'vocab', v.lesson))
      if (z) out.push({ key: `cz:${v.id}`, type: 'typed', level: l, q: P(z.sentence), a: v.reading, w: [], line: `${P(z.sentence)} ［${v.meanings.en.slice(0, 2).join('; ')}／${v.meanings.zhHant.slice(0, 2).join('；')}］ ✔ ${v.word}(${[v.reading, ...(v.readings ?? [])].join('/')})`, data: { s: z.sentence, key: z.key } })
    }
  }
  return out
}

/** Questions with a second right answer, mixed into"""),
("""      return forms()
  }""","""      return forms()
    case 'derived':
      return derived()
  }"""),
("  add('order', '', '', [], '昨日、","""  add('typed', '', '', [], '「あした、いっしょに映画を（　）か。」 ［見る + 〜ませんか］ Shall we see a film together tomorrow?／明天要不要一起看電影？ ✔ 見る', 'order')
  add('typed', '', '', [], '（　）に会いました。 ［friend／朋友］ ✔ 学校(がっこう)', 'order')
  add('spot', '', '', [], '1[明日] 2[学校] 3[へ] 4[行きます。] ✔ 3 → に', 'order')
  add('spot', '', '', [], '1[母] 2[は] 3[新聞] 4[を] 5[読みます。] ✔ 5 → 読んでいます。', 'order')
  add('rewrite', '', '', [], '毎日、日本語を勉強します。 【勉強します】→ plain form (dictionary form) ✔ 勉強した', 'order')
  add('rewrite', '', '', [], '学校へ行きます。 【行きます】→ polite negative (ません) ✔ 行かません', 'order')
  add('order', '', '', [], '昨日、"""),
])
edit('scripts/judge/candidates.ts',[
("// ---------- steps ----------\n","""// ---------- steps ----------

/** The verbs among some words, for rewriting sentences. */
export const verbsOf = (words: readonly VocabItem[]) => words.flatMap((v) => {
  const c = drillable(v, 'verb')
  return c ? [{ v, c }] : []
})
"""),
("import { kanjiReadings } from","import { drillable } from '../../src/lib/conjDrill.ts'\nimport { kanjiReadings } from"),
])
