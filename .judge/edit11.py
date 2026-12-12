exec(open('.judge/edit10.py',encoding='utf-8').read().split("cutedit('src/lib/questions.ts',cuts=[")[0])
cutedit('src/lib/practiceGen.ts',[
("type Localized, type PathFile, type Tag, type VocabItem }","type Localized, type PathFile, type VocabItem }"),
("import { parseFurigana, readingOf, replaceRange, splitAt, stripFurigana, wordFurigana } from './furigana.ts'","import { MIN_WRONG } from './checked.ts'\nimport { readingOf, stripFurigana, wordFurigana } from './furigana.ts'"),
("import { posGroup, sharesMeaning, wordTxt, type PosGroup } from './questions.ts'","import { arrange, wordTxt } from './questions.ts'"),
])
for f,(o,w1,w2) in {'src/i18n/en.json':('  "q.odd.ask": "Three of these are in the category “{category}”. Which one is not?",\n','  "q.odd.whyPos"','  "q.odd.whyGroup"'),'src/i18n/zh-Hant.json':('  "q.odd.ask": "其中三個屬於『{category}』，哪一個不是？",\n','  "q.odd.whyPos"','  "q.odd.whyGroup"')}.items():
    s=io.open(f,encoding='utf-8',newline='').read(); crlf='\r\n' in s
    out=[]
    for l in s.replace('\r\n','\n').split('\n'):
        if l.startswith(w1) or l.startswith(w2) or l.startswith('  "q.odd.pos.'): continue
        out.append(l)
        if l.startswith('  "q.odd":'): out.append(o.rstrip('\n'))
    t='\n'.join(out); io.open(f,'w',encoding='utf-8',newline='').write(t.replace('\n','\r\n') if crlf else t)

cutedit('src/lib/checkpoint.ts',[
("    orderPoints.add(p.id)\n    out.push({ ...grammarOrderQuestion(p, o, rng), section: 'order' })\n","    const q = grammarOrderQuestion(p, o, rng)\n    if (!q) continue\n    orderPoints.add(p.id)\n    out.push({ ...q, section: 'order' })\n"),
])
cutedit('src/lib/mock.ts',[
("(v) => contextQuestion(v, vocab, rng)).length","(v) => v.checked?.cx).length"),
("kanjiReadingQuestion(v, vocab, rng)","kanjiReadingQuestion(v, rng)"),
("kanjiWritingQuestion(v, kanjiPool, homophones, rng, content.kanji)","kanjiWritingQuestion(v, rng)"),
("contextQuestion(v, vocab, rng))\n      case","contextQuestion(v, rng))\n      case"),
("  homophoneKanji,\n",""),
("  const kanjiPool = [...kanjiCounts(vocab).keys()]\n  const homophones = homophoneKanji(vocab)\n",""),
("  kanjiCounts,\n",""),
])
cutedit('src/lib/kanjiDrill.ts',[
("import { homophoneKanji, kanjiCounts, kanjiReadingQuestion, kanjiWritingQuestion } from './checkpoint.ts'\nimport { arrange, meaningText } from './questions.ts'\nimport { shuffle, type Rng }","import { kanjiReadingQuestion, kanjiWritingQuestion } from './checkpoint.ts'\nimport { MIN_WRONG } from './checked.ts'\nimport { arrange } from './questions.ts'\nimport { sample, shuffle, type Rng }"),
("  const pool = [...vocab.values()]\n  for (const v of shuffle(compoundsOf(k, vocab), rng)) {\n    const q = kanjiReadingQuestion(v, pool, rng)\n","  for (const v of shuffle(compoundsOf(k, vocab), rng)) {\n    const q = kanjiReadingQuestion(v, rng)\n"),
("  rng: Rng,\n  kanji?: readonly Kanji[],\n): McQuestion | undefined {\n  const pool = [...vocab.values()]\n  const kanjiPool = [...kanjiCounts(pool).keys()]\n  const homophones = homophoneKanji(pool)\n  for (const v of shuffle(compoundsOf(k, vocab), rng)) {\n    const q = kanjiWritingQuestion(v, kanjiPool, homophones, rng, kanji, k.char)\n",
 "  rng: Rng,\n): McQuestion | undefined {\n  // A word whose wrong spellings replace this kanji first: the question is about it.\n  const words = shuffle(compoundsOf(k, vocab), rng)\n  const about = (v: VocabItem) => (v.checked?.kw ?? []).filter((w) => !w.includes(k.char)).length\n  for (const v of words.sort((a, b) => about(b) - about(a))) {\n    const q = kanjiWritingQuestion(v, rng)\n"),
("  lesson: readonly Kanji[],\n  pool: readonly Kanji[],\n","  lesson: readonly Kanji[],\n"),
("kanjiMeaningQuestion(k, pool, rng)\n    if (meaning)","kanjiMeaningQuestion(k, rng)\n    if (meaning)"),
("        (x: Kanji, v: typeof vocab, r: Rng) => kanjiInWordWritingQuestion(x, v, r, pool),\n        (x: Kanji, v: typeof vocab, r: Rng) => kanjiFillQuestion(x, pool, v, r),\n","        kanjiInWordWritingQuestion,\n        kanjiFillQuestion,\n"),
("      const own = kanjiOwnReadingQuestion(k, pool, rng)\n","      const own = kanjiOwnReadingQuestion(k, rng)\n"),
],[
("/** 学 → \"study, learning\" */","/** Words of the level that contain the kanji","""/** 学 → "study, learning" */
export function kanjiMeaningQuestion(k: Kanji, rng: Rng): McQuestion | undefined {
  const wrong = k.checked?.m
  if (!wrong || wrong.length < MIN_WRONG) return undefined
  const a = arrange(kanjiMeaning(k), sample(wrong, MIN_WRONG, rng), rng)
  return {
    kind: 'mc',
    qid: `km-${k.id}`,
    key: `km:${k.id}`,
    variant: 'kanjiMeaning',
    itemIds: [k.id],
    prompt: ja(k.char),
    options: a.options.map((o) => loc(o)),
    answer: a.answer,
  }
}

/**
 * One of the kanji's own readings, for a kanji with no compound to ask about in a word:
 * without this such a kanji (most of N1) would only ever get a meaning question.
 */
export function kanjiOwnReadingQuestion(k: Kanji, rng: Rng): McQuestion | undefined {
  const own = k.checked?.own
  if (!own || own.w.length < MIN_WRONG) return undefined
  const a = arrange(own.a, sample(own.w, MIN_WRONG, rng), rng)
  return {
    kind: 'mc',
    qid: `ko-${k.id}`,
    key: `ko:${k.id}`,
    variant: 'kanjiOwnReading',
    itemIds: [k.id],
    prompt: ja(k.char),
    options: a.options.map((o) => ja(o)),
    answer: a.answer,
  }
}

"""),
("/** {〇校|がっこう} (school) → 学 */","/** One meaning question per kanji","""/** {〇校|がっこう} (school) → 学, once the word is taught. */
export function kanjiFillQuestion(k: Kanji, vocab: ReadonlyMap<string, unknown>, rng: Rng): McQuestion | undefined {
  const f = k.checked?.fill
  if (!f || f.w.length < MIN_WRONG || !vocab.has(f.id)) return undefined
  const a = arrange(k.char, sample(f.w, MIN_WRONG, rng), rng)
  return {
    kind: 'mc',
    qid: `kf-${k.id}`,
    key: `kf:${k.id}`,
    variant: 'kanjiFill',
    itemIds: [k.id],
    prompt: ja(`{${f.word.replace(k.char, '〇')}|${f.reading}}`),
    hint: f.meaning,
    options: a.options.map((c) => ja(c)),
    answer: a.answer,
  }
}

"""),
("/** A question for one kanji id (review and mistakes). */",None,"""/** A question for one kanji id (review and mistakes). */
export function kanjiQuestionForId(k: Kanji, vocab: ReadonlyMap<string, VocabItem>, rng: Rng): McQuestion | undefined {
  const rest = () => kanjiOwnReadingQuestion(k, rng) ?? kanjiMeaningQuestion(k, rng)
  const r = rng()
  if (r < 0.4) return kanjiMeaningQuestion(k, rng) ?? kanjiInWordReadingQuestion(k, vocab, rng) ?? rest()
  if (r < 0.7) return kanjiInWordReadingQuestion(k, vocab, rng) ?? rest()
  return kanjiFillQuestion(k, vocab, rng) ?? rest()
}
"""),
])
cutedit('src/lib/kanjiPractice.ts',[
("export function partsQuestion(k: Kanji, parts: KanjiParts, taught: readonly Kanji[], rng: Rng): PartsQuestion | undefined {\n  const own = parts[k.char]\n  if (!own || own.length < 2 || own.length >= PARTS_TILES) return undefined\n  const fromTaught = [...new Set(taught.filter((o) => o.char !== k.char).flatMap((o) => parts[o.char] ?? []))]\n  const others = [...shuffle(fromTaught, rng), ...shuffle(COMMON_PARTS, rng)].filter((p, i, all) => !own.includes(p) && p !== k.char && all.indexOf(p) === i)\n  if (others.length < PARTS_TILES - own.length) return undefined\n  const tiles = shuffle([...own, ...others.slice(0, PARTS_TILES - own.length)], rng)\n",
 "export function partsQuestion(k: Kanji, parts: KanjiParts, rng: Rng): PartsQuestion | undefined {\n  const own = parts[k.char]\n  const others = k.checked?.parts\n  if (!own || own.length < 2 || !others || others.length < MIN_WRONG) return undefined\n  const tiles = shuffle([...own, ...shuffle(others, rng).slice(0, Math.max(MIN_WRONG, PARTS_TILES - own.length))], rng)\n"),
("    kind: 'parts',\n    qid: qid('parts', k.id),\n","    kind: 'parts',\n    qid: qid('parts', k.id),\n    key: `parts:${k.id}`,\n"),
("(in any order). Wrong tiles are parts of other kanji taught by then (or common parts), never one of the answer's.","(in any order). Wrong tiles are judged ones: they are nowhere in the kanji, not even inside one of its parts."),
("  /** Kanji taught at or before this lesson (wrong parts come from them). Default: the pool. */\n  taught?: readonly Kanji[]\n",""),
("  lesson: readonly Kanji[],\n  pool: readonly Kanji[],\n","  lesson: readonly Kanji[],\n"),
("buildKanjiSession(lesson, pool, vocab, rng)","buildKanjiSession(lesson, vocab, rng)"),
("kanjiInWordWritingQuestion(k, vocab, rng, pool)","kanjiInWordWritingQuestion(k, vocab, rng)"),
("partsQuestion(k, opts.parts!, opts.taught ?? pool, rng)","partsQuestion(k, opts.parts!, rng)"),
("import { matchQuestion } from './questions.ts'","import { MIN_WRONG } from './checked.ts'\nimport { matchQuestion } from './questions.ts'"),
],[("/** Common parts, for wrong choices","/** How many tiles a parts question","")])
cutedit('src/lib/customQuiz.ts',[
("vocabMeaningQuestion(v, pool, rng() < 0.5 ? 'ja2m' : 'm2ja', rng)","vocabMeaningQuestion(v, rng() < 0.5 ? 'ja2m' : 'm2ja', rng)"),
("vocabListenQuestion(v, pool, rng)","vocabListenQuestion(v, rng)"),
("return kind && vocabQuestionOf(kind, v, pool, env(), rng)","return kind && vocabQuestionOf(kind, v, rng)"),
("function vocabUnit(v: VocabItem, data: QuizLevel, content: QuizContent, source: string): Unit {\n  const pos = stepPosition(data, `vocab:${v.lesson}`)\n  const pool = wordsTaughtBy(data, pos)\n  const env = () => genEnv(stepCtx(content, data, `vocab:${v.lesson}`))\n","function vocabUnit(v: VocabItem, source: string): Unit {\n"),
("function grammarUnit(p: GrammarPoint, data: QuizLevel, content: QuizContent, source: string): Unit {\n  const pos = stepPosition(data, `grammar:${p.lesson}`)\n  const pool = data.grammar.filter((g) => stepPosition(data, `grammar:${g.lesson}`) <= pos)\n","function grammarUnit(p: GrammarPoint, data: QuizLevel, content: QuizContent, source: string): Unit {\n"),
("  if (pool.length >= 4) types.push('pattern')\n  types.push('transform', 'dictation')","  if (p.checked?.pattern) types.push('pattern')\n  types.push('transform', 'dictation')"),
("      if (type === 'pattern' && pool.length >= 4) return grammarPatternQuestion(p, pool, rng)\n","      if (type === 'pattern') return grammarPatternQuestion(p, rng)\n"),
("grammarQuestionOf(kind, p, pool, env(), rng)","grammarQuestionOf(kind, p, env(), rng)"),
("  const pool = data.kanji.filter((o) => stepPosition(data, `kanji:${o.lesson}`) <= pos)\n",""),
("  const allWords = new Set([...content.words.values()].map((v) => v.word))\n",""),
("      // Wrong parts come from the kanji taught by this lesson.\n      if (type === 'parts') return parts && partsQuestion(k, parts, pool, rng)\n","      if (type === 'parts') return parts && partsQuestion(k, parts, rng)\n"),
("      if (type === 'kanjiWriting') return kanjiInWordWritingQuestion(k, taught, rng, pool)\n","      if (type === 'kanjiWriting') return kanjiInWordWritingQuestion(k, taught, rng)\n"),
("            ? kanjiInWordWritingQuestion(k, taught, rng, pool)\n","            ? kanjiInWordWritingQuestion(k, taught, rng)\n"),
("kanjiFillQuestion(k, pool, taught, rng, allWords)","kanjiFillQuestion(k, taught, rng)"),
("kanjiMeaningQuestion(k, pool, rng) ?? kanjiOwnReadingQuestion(k, pool, rng)","kanjiMeaningQuestion(k, rng) ?? kanjiOwnReadingQuestion(k, rng)"),
])
