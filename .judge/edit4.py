import sys
sys.path.insert(0,r'C:\Users\jacky\AppData\Local\Temp\claude\s\776848012360\scratchpad\py')
from edit import edit
edit('src/lib/practiceGen.ts',[
# spot: chosen wrong option given
("export function spotQuestion(point: GrammarPoint, fill: GrammarFill, rng: Rng): SpotQuestion | undefined {\n  const [before, after] = fill.furigana.split(BLANK)\n  if (after === undefined) return undefined\n",
 "export function spotWith(point: GrammarPoint, fill: GrammarFill, wrong: string): SpotQuestion | undefined {\n  const [before, after] = fill.furigana.split(BLANK)\n  if (after === undefined) return undefined\n"),
("""  const plainRight = stripFurigana(right)
  const wrongs = fill.options.filter((o, i) => {
    const w = stripFurigana(o)
    return i !== fill.answer && w !== plainRight && w.length > 0 && !mayAlsoFit(plainRight, w, fill.kind)
  })
  if (!wrongs.length) return undefined
  const wrong = wrongs[Math.floor(rng() * wrongs.length)]
""","""  const plainRight = stripFurigana(right)
"""),
("/** A grammar exercise with one of its wrong choices in the blank: tap the wrong part. */\n",
"""/** The wrong choices of an exercise that clearly make a mistake once they are in the sentence. */
export function spotChoices(fill: GrammarFill): number[] {
  const right = stripFurigana(fill.options[fill.answer])
  return fill.options.flatMap((o, i) => {
    const w = stripFurigana(o)
    return i !== fill.answer && w !== right && w.length > 0 && !mayAlsoFit(right, w, fill.kind) ? [i] : []
  })
}

/** A grammar exercise with one of its wrong choices in the blank: tap the wrong part. */
"""),
# transform split
("export function transformQuestion(s: BankSentence, ctx: StepCtx, verbs: readonly { v: VocabItem; c: Conjugable }[], rng: Rng): TypeQuestion | undefined {\n  const found = lastVerb(s.markup, verbs)\n  if (!found) return undefined\n",
"""export function transformTargets(s: BankSentence, ctx: StepCtx, verbs: readonly { v: VocabItem; c: Conjugable }[]): TransformTarget[] {
  const found = lastVerb(s.markup, verbs)
  if (!found) return []
"""),
("  if (PAST_WORDS.test(plainAll)) return undefined\n  const { v, c, from, shown } = found\n","  if (PAST_WORDS.test(plainAll)) return []\n  const { c, from } = found\n"),
("  const ok = targets.filter((t) =>","  return targets.filter((t) =>"),
("""  if (!ok.length) return undefined
  const t = ok[Math.floor(rng() * ok.length)]
  const answer = targetOf(c, t)
""","""}

export function transformQuestion(s: BankSentence, t: TransformTarget, verbs: readonly { v: VocabItem; c: Conjugable }[]): TypeQuestion | undefined {
  const found = lastVerb(s.markup, verbs)
  if (!found) return undefined
  const { v, c, shown } = found
  const answer = targetOf(c, t)
"""),
])
