import io,re
def cutedit(p,pairs=(),cuts=()):
    s=io.open(p,encoding='utf-8',newline='').read(); crlf='\r\n' in s; s=s.replace('\r\n','\n')
    for a,b,new in cuts:
        assert s.count(a)==1,(p,a[:60],s.count(a)); i=s.index(a); j=s.index(b,i) if b else len(s); s=s[:i]+new+s[j:]
    for a,b in pairs:
        assert s.count(a)==1,(p,a[:90],s.count(a)); s=s.replace(a,b)
    io.open(p,'w',encoding='utf-8',newline='').write(s.replace('\n','\r\n') if crlf else s)

cutedit('src/lib/questions.ts',cuts=[
("export interface VocabSessionOptions {","// ---------- grammar ----------",""),
("export function buildGrammarSession(","// ---------- review and mistakes ----------",""),
("/** Re-test missed items with active questions. */",None,""),
])

cutedit('src/lib/practiceGen.ts',[
# build: judged orders
("  const orders = acceptedOrders(canon)\n","  const at0 = point.order.indexOf(order)\n  const judged = point.checked?.order?.[at0]\n  if (!judged) return undefined\n  const orders = [canon.map((_, i) => i), ...(judged.also ?? [])]\n"),
("    kind: 'build',\n    qid: qid('build'),\n","    kind: 'build',\n    qid: qid('build'),\n    key: `order:${point.id}:${at0}`,\n"),
("    kind: 'spot',\n    qid: qid('spot'),\n","    kind: 'spot',\n    qid: qid('spot'),\n    key: `spot:${point.id}:${point.fill.indexOf(fill)}`,\n"),
("export function spotWith(","""export function spotQuestion(point: GrammarPoint, fill: GrammarFill, rng: Rng): SpotQuestion | undefined {
  const judged = point.checked?.spot?.[point.fill.indexOf(fill)]
  return judged?.length ? spotWith(point, fill, fill.options[judged[Math.floor(rng() * judged.length)]]) : undefined
}

/** The same with a given wrong choice. */
export function spotWith("""),
("export function typedClozeQuestion(point: GrammarPoint, fill: GrammarFill, base: string | undefined): TypeQuestion | undefined {\n","""export function typedClozeQuestion(point: GrammarPoint, fill: GrammarFill): TypeQuestion | undefined {
  const judged = point.checked?.typed?.[point.fill.indexOf(fill)]
  return judged && typedClozeWith(point, fill, judged.base, judged.accept)
}

/** The same before judging: the word to change, and the other answers accepted. */
export function typedClozeWith(point: GrammarPoint, fill: GrammarFill, base: string | undefined, accept: readonly string[] = []): TypeQuestion | undefined {
"""),
("    itemIds: [point.id],\n    word: answer,\n    answer,\n    reading,\n    accept: [plain],\n","    key: `typed:${point.id}:${point.fill.indexOf(fill)}`,\n    itemIds: [point.id],\n    word: answer,\n    answer,\n    reading,\n    accept: [plain, ...accept],\n"),
("    qid: qid('transform'),\n","    qid: qid('transform'),\n    key: `rewrite:${s.pointId}:${s.key.slice(s.pointId.length + 1)}`,\n"),
("/** Rewrite the marked verb at the end of a sentence (`verb`) into another form, typed. */\n","""/** A judged rewriting of one of a point's sentences, once the form is taught. */
export function rewriteQuestion(p: GrammarPoint, ctx: StepCtx, verbs: readonly { v: VocabItem; c: Conjugable }[], rng: Rng): TypeQuestion | undefined {
  const judged = p.checked?.rewrite ?? {}
  for (const s of shuffle(pointSentences(p), rng)) {
    const r = judged[s.key.slice(p.id.length + 1)]
    const verb = r && formTaught(ctx, TARGET_FORM[r.t as TransformTarget]) ? verbs.find((x) => x.v.id === r.v) : undefined
    const q = verb && transformQuestion(s, r.t as TransformTarget, verb)
    if (q) return q
  }
  return undefined
}

/** Rewrite the marked verb at the end of a sentence (`verb`) into another form, typed. */
"""),
],[
("/**\n * A lesson word blanked in a sentence the learner has met","// ---------- 5. odd one out ----------","""/** A lesson word left out of a sentence the learner has met: type it, with its meaning as the hint. */
export function vocabClozeQuestion(v: VocabItem): TypeQuestion | undefined {
  const z = v.checked?.cz
  if (!z) return undefined
  return {
    kind: 'type',
    variant: 'cloze',
    qid: qid('cloze'),
    key: `cz:${v.id}`,
    itemIds: [v.id],
    word: wordFurigana(v.word, v.reading),
    answer: wordFurigana(v.word, v.reading),
    reading: v.reading,
    accept: [v.word, ...(v.alt ?? []), ...(v.readings ?? []), ...(z.accept ?? [])],
    sentence: ja(z.s),
    hint: { en: v.meanings.en.slice(0, 2).join('; '), zhHant: v.meanings.zhHant.slice(0, 2).join('；') },
    explain: { en: z.en, zhHant: z.zhHant },
  }
}

"""),
("/** Categories clear enough to sort words by","// ---------- 6. best reply ----------","""/**
 * Four words, three of one category: which one does not belong? The category is named in the question (家族, 食べ物 …),
 * so a word is either in it or not and there is no other way to sort the four.
 */
export function oddQuestion(item: VocabItem, rng: Rng): McQuestion | undefined {
  const o = item.checked?.odd
  if (!o || o.in.length < 2 || !o.out.length) return undefined
  const odd = o.out[Math.floor(rng() * o.out.length)]
  const { options, answer } = arrange(odd, [wordFurigana(item.word, item.reading), ...shuffle(o.in, rng).slice(0, 2)], rng)
  const category = both(`tag.${o.tag}` as Key)
  return {
    kind: 'mc',
    qid: qid('odd'),
    key: `odd:${item.id}`,
    variant: 'odd',
    itemIds: [item.id],
    ask: both('q.odd.ask', { category }),
    options: options.map((x) => ja(x)),
    answer,
    explain: both('q.odd.why', { word: stripFurigana(odd), category }),
  }
}

"""),
("/** Which of the two did you hear? The options show","// ---------- 9. paraphrase ----------","""/** Which of the two did you hear: the word, or one that differs in a single sound? The options show the word and its reading. */
export function minimalPairQuestion(v: VocabItem, rng: Rng): McQuestion | undefined {
  const other = v.checked?.mp?.length ? v.checked.mp[Math.floor(rng() * v.checked.mp.length)] : undefined
  const why = other && minimalDifference(v.reading, other.reading)
  if (!other || !why) return undefined
  const show = (h: { word: string; reading: string }) => (h.word === h.reading ? h.word : `${wordFurigana(h.word, h.reading)}（${h.reading}）`)
  const { options, answer } = arrange(show(v), [show(other)], rng)
  return {
    kind: 'mc',
    qid: qid('pair'),
    key: `mp:${v.id}:${other.id}`,
    variant: 'minimalPair',
    itemIds: [v.id],
    audio: v.reading,
    options: options.map((x) => ja(x)),
    answer,
    explain: both(`q.minimalPair.${why}` as Key),
  }
}

"""),
("/** Words that are not asked as synonyms:",None,"""/** 言い換え: the word closest in meaning, among words that are not close to it. */
export function synonymQuestion(item: VocabItem, rng: Rng): McQuestion | undefined {
  const s = item.checked?.sy
  if (!s || s.w.length < MIN_WRONG) return undefined
  const { options, answer } = arrange(s.a, shuffle(s.w, rng).slice(0, MIN_WRONG), rng)
  return {
    kind: 'mc',
    qid: qid('synonym'),
    key: `sy:${item.id}`,
    variant: 'synonym',
    itemIds: [item.id],
    prompt: wordTxt(item),
    options: options.map((x) => ja(x)),
    answer,
    explain: both('q.synonym.why', { a: item.word, b: stripFurigana(s.a), meaning: s.meaning }),
  }
}
"""),
])

cutedit('src/lib/practiceSession.ts',[
("import { contextQuestion, homophoneKanji, kanjiCounts, kanjiReadingQuestion, kanjiWritingQuestion } from","import { contextQuestion, kanjiReadingQuestion, kanjiWritingQuestion } from"),
("  hearables,\n",""),("  minimalPairs,\n",""),("  transformQuestion,\n","  rewriteQuestion,\n"),("  baseOfChoices,\n",""),
("  type BankSentence,\n",""),("  type Hearable,\n",""),
("  bank: BankSentence[]\n",""),("  pairs: () => [Hearable, Hearable][]\n",""),
("  let pairs: [Hearable, Hearable][] | undefined\n",""),
("    bank: taughtPoints(ctx).flatMap(pointSentences),\n",""),("    pairs: () => (pairs ??= minimalPairs(hearables(ctx))),\n",""),
("/** The material of one step, worked out once: taught words, sentences, verbs and minimal pairs. */","/** The material of one step, worked out once: taught words and verbs. */"),
("  taughtPoints,\n",""),
("export function vocabQuestionOf(kind: VocabKind, item: VocabItem, pool: readonly VocabItem[], env: GenEnv | undefined, rng: Rng)","export function vocabQuestionOf(kind: VocabKind, item: VocabItem, rng: Rng)"),
("vocabMeaningQuestion(item, pool, rng() < 0.5 ? 'ja2m' : 'm2ja', rng)","vocabMeaningQuestion(item, rng() < 0.5 ? 'ja2m' : 'm2ja', rng)"),
("vocabListenQuestion(item, pool, rng)","vocabListenQuestion(item, rng)"),
("env && oddQuestion(item, env.words, rng)","oddQuestion(item, rng)"),
("env && synonymQuestion(item, env.words, rng)","synonymQuestion(item, rng)"),
("    // The exam's word questions, on the word's example sentence: 漢字読み, 表記, 文脈規定 (wrong choices from\n    // the words taught so far).\n","    // The exam's word questions, on the word's example sentence: 漢字読み, 表記, 文脈規定.\n"),
("fresh(kanjiReadingQuestion(item, env?.words ?? pool, rng))","fresh(kanjiReadingQuestion(item, rng))"),
("    case 'kanjiWriting': {\n      const w = writingPool(env?.words ?? pool)\n      return fresh(kanjiWritingQuestion(item, w.kanji, w.homophones, rng))\n    }\n","    case 'kanjiWriting':\n      return fresh(kanjiWritingQuestion(item, rng))\n"),
("fresh(contextQuestion(item, env?.words ?? pool, rng))","fresh(contextQuestion(item, rng))"),
("    case 'minimalPair': {\n      if (!env) return undefined\n      const mine = env.pairs().filter(([a, b]) => a.itemId === item.id || b.itemId === item.id)\n      const pair = pick(mine, rng)\n      return pair && minimalPairQuestion(pair, rng, pair[0].itemId === item.id ? 0 : 1)\n    }\n","    case 'minimalPair':\n      return minimalPairQuestion(item, rng)\n"),
("env && vocabClozeQuestion(item, env.bank, rng)","vocabClozeQuestion(item)"),
("export function grammarQuestionOf(kind: GrammarKind, p: GrammarPoint, pool: readonly GrammarPoint[], env: GenEnv | undefined, rng: Rng)","export function grammarQuestionOf(kind: GrammarKind, p: GrammarPoint, env: GenEnv | undefined, rng: Rng)"),
("    case 'order': {\n      const o = pick(p.order, rng)\n      return o && grammarOrderQuestion(p, o, rng)\n    }\n","    case 'order':\n      return firstOf(p.order, rng, (o) => grammarOrderQuestion(p, o, rng))\n"),
("pool.length >= 4 ? grammarPatternQuestion(p, pool, rng) : undefined","grammarPatternQuestion(p, rng)"),
("typedClozeQuestion(p, f, env && baseOfChoices(f, env.words))","typedClozeQuestion(p, f)"),
("env && firstOf(pointSentences(p), rng, (s) => transformQuestion(s, env.ctx, env.verbs, rng))","env && rewriteQuestion(p, env.ctx, env.verbs, rng)"),
("export function buildVocabPractice(lesson: readonly VocabItem[], pool: readonly VocabItem[], opts: PracticeOptions, rng: Rng)","export function buildVocabPractice(lesson: readonly VocabItem[], opts: PracticeOptions, rng: Rng)"),
("  const env = opts.ctx && genEnv(opts.ctx)\n  // The session ends","  // The session ends"),
("make: (k) => vocabQuestionOf(k as VocabKind, item, pool, env, rng) }","make: (k) => vocabQuestionOf(k as VocabKind, item, rng) }"),
("    for (let i = 0; qs.length < (wantMatch ? size - 1 : size); i++) qs.push(vocabMeaningQuestion(order[i % order.length], pool, 'ja2m', rng))\n","    for (let i = 0; qs.length < (wantMatch ? size - 1 : size); i++) {\n      const item = order[i % order.length]\n      qs.push(vocabMeaningQuestion(item, 'ja2m', rng) ?? flashQuestion(item.id))\n    }\n"),
("export function buildGrammarPractice(lesson: readonly GrammarPoint[], pool: readonly GrammarPoint[], opts: PracticeOptions, rng: Rng)","export function buildGrammarPractice(lesson: readonly GrammarPoint[], opts: PracticeOptions, rng: Rng)"),
("grammarQuestionOf(k as GrammarKind, p, pool, env, rng)","grammarQuestionOf(k as GrammarKind, p, env, rng)"),
("        const ctx = opts.ctxOf?.(id)\n        const env = ctx && genEnv(ctx)\n        // Flashcards","        // Flashcards"),
("vocabQuestionOf(k as VocabKind, v, lookup.vocabPool(v), env, rng)","vocabQuestionOf(k as VocabKind, v, rng)"),
("grammarQuestionOf(k as GrammarKind, p, [], env, rng)","grammarQuestionOf(k as GrammarKind, p, env, rng)"),
("          kinds: ['kanji', 'parts', 'write'],\n","          kinds: ['kanji', 'parts', 'write'],\n"),
("opts.parts && partsQuestion(k, opts.parts, kanji.taught, rng)","opts.parts && partsQuestion(k, opts.parts, rng)"),
],[("/** The kanji of a set of words and the kana readings several of them share","/** The exam generators name a question",""),])
cutedit('src/lib/questions.ts',[("  vocabPool: (item: VocabItem) => readonly VocabItem[]\n","")])
cutedit('src/pages/common.tsx',[("    vocabPool: (item) => all.byLevel.get(item.level)?.vocab ?? [],\n","")])
