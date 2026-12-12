exec(open('.judge/edit10.py',encoding='utf-8').read().split("cutedit('src/lib/questions.ts',cuts=[")[0])
cutedit('src/lib/conjDrill.ts',[
("    qid: qid('conj-type'),\n","    qid: qid('conj-type'),\n    key: conjKey(c, form),\n"),
("    qid: qid('conj'),\n","    qid: qid('conj'),\n    key: conjKey(c, form),\n"),
("    qid: qid('conj-group'),\n","    qid: qid('conj-group'),\n    key: `group:${c.group}:${c.word}`,\n"),
("/** Every wrong choice a question on this word and form can have","/** A conjugation question in the judged list: conjugation is made by rule, so it is judged per kind of word and form. */\nexport const conjKey = (c: Conjugable, form: ConjForm, ending?: string) => `conj:${conjClass(c, form)}:${form}${ending ? `-${ending}` : ''}`\n\n/** Every wrong choice a question on this word and form can have"),
])
cutedit('src/lib/conjLessons.ts',[
("    qid: qid('lesson-type'),\n","    qid: qid('lesson-type'),\n    key: conjKey(w.c, 'masu', t.ending),\n"),
("    qid: qid('lesson-choice'),\n","    qid: qid('lesson-choice'),\n    key: conjKey(w.c, 'masu', t.ending),\n"),
("      qid: qid('lesson-spot'),\n","      qid: qid('lesson-spot'),\n      key: conjKey(bad.c, t.form as ConjForm, t.ending),\n"),
("    qid: qid('lesson-odd'),\n","    qid: qid('lesson-odd'),\n    key: `group:${groupOf(odd)}:${odd.c.word}`,\n"),
("  const others = [{ form: 'masu' } as LessonTarget, ...POLITE_ENDINGS.map((ending): LessonTarget => ({ form: 'masu', ending }))]\n    .filter((o) => o.ending !== t.ending)\n    .map((o) => targetAnswer(w.c, o))\n    .filter((x): x is Conjugated => !!x)\n","  const others = otherEndings(w.c, t)\n"),
("/** Choose the form among four (the ます-form lesson also","""/** The word's other polite forms (行きます, 行きません … for 行きました). */
const otherEndings = (c: Conjugable, t: LessonTarget): Conjugated[] =>
  [{ form: 'masu' } as LessonTarget, ...POLITE_ENDINGS.map((ending): LessonTarget => ({ form: 'masu', ending }))]
    .filter((o) => o.ending !== t.ending)
    .map((o) => targetAnswer(c, o))
    .filter((x): x is Conjugated => !!x)

/** Every wrong choice a question on a polite ending can have, for the judges. */
export function endingWrongs(c: Conjugable, ending: PoliteEnding): Written[] {
  const t: LessonTarget = { form: 'masu', ending }
  const answer = targetAnswer(c, t)
  if (!answer) return []
  const right = show(c, answer)
  const out: Written[] = []
  for (const x of [...targetMistakes(c, t, answer), ...otherEndings(c, t)]) {
    const s = show(c, x)
    if (!same(s, right) && !out.some((o) => same(o, s))) out.push({ word: s.word, reading: s.reading })
  }
  return out
}

/** Choose the form among four (the ます-form lesson also"""),
])
cutedit('src/lib/reading.ts',[
("      qid: `${p.id}-${i}`,\n","      qid: `${p.id}-${i}`,\n      key: `read:${p.id}:${i}`,\n"),
("      qid: `${c.id}-${i + 1}`,\n","      qid: `${c.id}-${i + 1}`,\n      key: `cloze:${c.id}:${i}`,\n"),
("    qid: it.id,\n","    qid: it.id,\n    key: `listen:${it.id}`,\n"),
])
cutedit('src/lib/practiceGen.ts',[("    qid: qid('reply'),\n","    qid: qid('reply'),\n    key: `listen:${it.id}`,\n")])
cutedit('src/lib/topicDrill.ts',[("    qid: quiz.id,\n","    qid: quiz.id,\n    key: `topic:${quiz.id}`,\n")])
cutedit('src/lib/customQuiz.ts',[
("    if (v) return vocabUnit(v, data, content, source)","    if (v) return vocabUnit(v, source)"),
("vocabUnit(v, data, content, key)","vocabUnit(v, key)"),
])
cutedit('src/lib/mock.ts',[("export function mockSupply(content: MockContent, rng: Rng)","export function mockSupply(content: MockContent)")])
cutedit('scripts/coverage.ts',[("listening: d.listening }, mulberry32(1))","listening: d.listening })")])
cutedit('src/pages/common.tsx',[("        const data = all.byLevel.get(k.level)\n        // the words under a kanji may be from an easier level\n        return data ? kanjiQuestionForId(k, data.kanji, all.vocab, rng) : undefined\n","        // the words under a kanji may be from an easier level\n        return kanjiQuestionForId(k, all.vocab, rng)\n")])
cutedit('src/pages/Practice.tsx',[
("buildVocabPractice(items, data.vocab, {","buildVocabPractice(items, {"),
("      // Wrong parts come from kanji taught by this lesson (kanji lessons are taught in number order).\n      const taught = data.kanji.filter((k) => k.lesson <= lesson)\n",""),
("data.kanji.filter((k) => k.lesson === lesson), data.kanji, words, { prefs, strokes, parts, taught }, rng)","data.kanji.filter((k) => k.lesson === lesson), words, { prefs, strokes, parts }, rng)"),
("      data.grammar.filter((p) => p.lesson === lesson),\n      data.grammar,\n","      data.grammar.filter((p) => p.lesson === lesson),\n"),
])
# speed round
cutedit('src/lib/speedRound.ts',[
("interface Entry {\n  id: string\n  prompt: Txt\n  meaning: Localized\n}","interface Entry {\n  id: string\n  prompt: Txt\n  meaning: Localized\n  /** Judged wrong meanings. */\n  wrong: readonly Localized[]\n}"),
("function items(entries: readonly Entry[], clash: (a: string, b: string) => boolean, rng: Rng, count: number): SpeedItem[] {","function items(all: readonly Entry[], rng: Rng, count: number): SpeedItem[] {\n  const entries = all.filter((e) => e.wrong.length)"),
("    const others = entries.filter((o) => o.id !== e.id && !clash(e.id, o.id))\n    if (!others.length) continue\n    const wrong = others[Math.floor(rng() * others.length)].meaning\n","    const wrong = e.wrong[Math.floor(rng() * e.wrong.length)]\n"),
(" * A round's questions on these words (a lesson's, with earlier lessons' when the lesson is short). A wrong meaning\n * is never one the word shares.\n"," * A round's questions on these words (a lesson's, with earlier lessons' when the lesson is short). The wrong meanings\n * are the word's judged ones.\n"),
("  const byId = new Map(words.map((w) => [w.id, w]))\n  const entries = words.map((w) => ({ id: w.id, prompt: wordTxt(w), meaning: meaningText(w) }))\n  return items(entries, (a, b) => sharesMeaning(byId.get(a)!, byId.get(b)!) || byId.get(a)!.word === byId.get(b)!.word, rng, count)\n","  return items(words.map((w) => ({ id: w.id, prompt: wordTxt(w), meaning: meaningText(w), wrong: (w.checked?.m ?? []).map((o) => o.meaning) })), rng, count)\n"),
("  const byId = new Map(kanji.map((k) => [k.id, k]))\n  const entries = kanji.map((k) => ({ id: k.id, prompt: ja(k.char), meaning: kanjiMeaning(k) }))\n  return items(entries, (a, b) => kanjiShareMeaning(byId.get(a)!, byId.get(b)!), rng, count)\n","  return items(kanji.map((k) => ({ id: k.id, prompt: ja(k.char), meaning: kanjiMeaning(k), wrong: k.checked?.m ?? [] })), rng, count)\n"),
("import { meaningText, sharesMeaning, wordTxt }","import { meaningText, wordTxt }"),
],[("/** Two kanji share a meaning when","function items(","")])
# judge scripts
cutedit('scripts/judge/sets.ts',[
("transformTargets, typedClozeQuestion, lastVerb }","transformTargets, typedClozeWith, lastVerb }"),
("typedClozeQuestion(p, f, base)","typedClozeWith(p, f, base)"),
("  for (const g of [1, 2, 3]) {","""  for (const ending of POLITE_ENDINGS) {
    const done = new Map<string, number>()
    for (const v of all) {
      const c = drillable(v, 'verb')
      const a = c && targetAnswer(c, { form: 'masu', ending })
      if (!c || !a) continue
      const key = conjKey(c, 'masu', ending)
      const n = done.get(key) ?? 0
      if (n >= 2) continue
      done.set(key, n + 1)
      const w = endingWrongs(c, ending).map((x) => `${x.word === x.reading ? x.word : `${x.word}[${x.reading}]`}`)
      out.push({ key: `${key}:${n}`, type: 'conj', level: 'all', q: `${c.word} ${ending}`, a: a.word, w, line: `${c.word}[${c.reading}] → 〜${ENDING_JA[ending]} ✔ ${a.word} ✘ ${opts2(w)}` })
    }
  }
  for (const g of [1, 2, 3]) {"""),
("import { conjClass, conjWrongs, drillAnswer, drillPrompt, drillable } from '../../src/lib/conjDrill.ts'\n","import { conjClass, conjKey, conjWrongs, drillAnswer, drillPrompt, drillable } from '../../src/lib/conjDrill.ts'\nimport { endingWrongs, targetAnswer } from '../../src/lib/conjLessons.ts'\nimport { ENDING_JA, POLITE_ENDINGS } from '../../src/lib/types.ts'\n"),
])
# plugin
cutedit('scripts/vite-lesson-data.ts',[
("import { searchDocs,","import { expandGrammar, expandKanji, expandVocab, type CheckedFile, type Lookup } from '../src/lib/checked.ts'\nimport { searchDocs,"),
("  const lessonsOf = (items","""  // The judged wrong options go out with the item they belong to, as text: they may be words of another lesson.
  const checkedOf = (lv: string, watch: (p: string) => void) => {
    const all = LEVELS.map((l) => level(l, watch))
    const byId = <T,>(xs: unknown[]) => new Map((xs as ({ id: string } & T)[]).map((x) => [x.id, x as T]))
    const of: Lookup = {
      vocab: byId<VocabItem>(all.flatMap((d) => d.vocab)),
      grammar: byId<GrammarPoint>(all.flatMap((d) => d.grammarFile?.points ?? [])),
      kanji: byId<Kanji>(all.flatMap((d) => d.kanjiFile?.kanji ?? [])),
    }
    const file = read<CheckedFile>(file_('checked', lv), watch) ?? { vocab: {}, grammar: {}, kanji: {} }
    return { of, file }
  }
  const lessonsOf = (items"""),
("          return json(d.vocab.filter((v) => v.lesson === lesson))\n","          return json(d.vocab.filter((v) => v.lesson === lesson).map((v) => withChecked(v, checked!.file.vocab[v.id], (s) => expandVocab(s, checked!.of))))\n"),
("          return json((d.grammarFile?.points ?? []).filter((p) => p.lesson === lesson))\n","          return json((d.grammarFile?.points ?? []).filter((p) => p.lesson === lesson).map((p) => withChecked(p, checked!.file.grammar[p.id], (s) => expandGrammar(s, checked!.of))))\n"),
("          return json((d.kanjiFile?.kanji ?? []).filter((k) => k.lesson === lesson))\n","          return json((d.kanjiFile?.kanji ?? []).filter((k) => k.lesson === lesson).map((k) => withChecked(k, checked!.file.kanji[k.id], (s) => expandKanji(s, checked!.of))))\n"),
("      const lesson = Number(n)\n","      const lesson = Number(n)\n      const checked = kind === 'vocab' || kind === 'grammar' || kind === 'kanji' ? checkedOf(lv, watch) : undefined\n"),
("export function lessonData(root: string): Plugin {","const withChecked = <T extends object, S>(item: T, stored: S | undefined, expand: (s: S) => unknown): T => (stored ? { ...item, checked: expand(stored) } : item)\n\nexport function lessonData(root: string): Plugin {"),
])
s=io.open('scripts/vite-lesson-data.ts',encoding='utf-8',newline='').read(); s=s.replace("file_('checked', lv)","file('checked', lv)").replace("    const file = read<CheckedFile>(file(","    const stored = read<CheckedFile>(file(").replace("    return { of, file }","    return { of, file: stored }")
io.open('scripts/vite-lesson-data.ts','w',encoding='utf-8',newline='').write(s)
# checked.ts: glosses as the questions show them
cutedit('src/lib/checked.ts',[
("import type { GrammarPoint, Kanji, Localized, Tag, VocabItem } from '../data/schema.ts'\nimport { wordFurigana } from './furigana.ts'\n","import type { GrammarPoint, Kanji, Localized, Tag, VocabItem } from '../data/schema.ts'\nimport { wordFurigana } from './furigana.ts'\nimport { closeMeaning, meaningText } from './meaning.ts'\n"),
("const meaning = (v: Pick<VocabItem, 'meanings'>): Localized => ({ en: v.meanings.en.join('; '), zhHant: v.meanings.zhHant.join('；') })\n",""),
("export function expandVocab(s: StoredVocab, of: Lookup, main: (v: VocabItem) => Localized | undefined): CheckedVocab {","/** `item`: the word the options belong to. */\nexport function expandVocab(item: VocabItem, s: StoredVocab, of: Lookup): CheckedVocab {"),
("    m: m.map((id) => ({ ja: ja(id), meaning: meaning(need(of.vocab, id)) })),","    m: (m ?? []).map((id) => ({ ja: ja(id), meaning: meaningText(need(of.vocab, id)) })),"),
("meaning: main(need(of.vocab, sy.a)) ?? meaning(need(of.vocab, sy.a))","meaning: closeMeaning(item, need(of.vocab, sy.a)) ?? meaningText(need(of.vocab, sy.a))"),
("meaning: meaning(v), w: s.fill!.w","meaning: meaningText(v), w: s.fill!.w"),
("  return { ...s, pattern: s.pattern.map(","  return { ...s, pattern: (s.pattern ?? []).map("),
("    m: s.m.map((id) => kanjiText","    m: (s.m ?? []).map((id) => kanjiText"),
])
s=io.open('scripts/vite-lesson-data.ts',encoding='utf-8',newline='').read(); s=s.replace("expandVocab(s, checked!.of)","expandVocab(v as unknown as VocabItem, s, checked!.of)")
io.open('scripts/vite-lesson-data.ts','w',encoding='utf-8',newline='').write(s)
# meaning.ts : meaningText + closeMeaning
q=io.open('src/lib/questions.ts',encoding='utf-8',newline='').read(); qc='\r\n' in q; q=q.replace('\r\n','\n')
i=q.index("export function meaningText("); j=q.index("export function wordTxt("); mt=q[i:j]; q=q[:i]+"export { meaningText } from './meaning.ts'\n\n"+q[j:]
q=q.replace("import { hasKanji, wordFurigana } from './furigana.ts'\n","import { hasKanji, wordFurigana } from './furigana.ts'\nimport { meaningText } from './meaning.ts'\n")
io.open('src/lib/questions.ts','w',encoding='utf-8',newline='').write(q.replace('\n','\r\n') if qc else q)
g=io.open('src/lib/practiceGen.ts',encoding='utf-8',newline='').read(); gc='\r\n' in g; g=g.replace('\r\n','\n')
i=g.index("const firstGloss ="); j=g.index("/** 言い換え: the word closest in meaning"); cm=g[i:j]; g=g[:i]+g[j:]
io.open('src/lib/practiceGen.ts','w',encoding='utf-8',newline='').write(g.replace('\n','\r\n') if gc else g)
io.open('src/lib/meaning.ts','w',encoding='utf-8',newline='').write("/** A word's meaning as questions show it. */\nimport type { Localized, VocabItem } from '../data/schema.ts'\n\n"+mt+cm.rstrip('\n')+'\n')
c=io.open('scripts/judge/candidates.ts',encoding='utf-8',newline='').read(); c=c.replace("import { closeMeaning, filledSentence,","import { closeMeaning } from '../../src/lib/meaning.ts'\nimport { filledSentence,"); io.open('scripts/judge/candidates.ts','w',encoding='utf-8',newline='').write(c)
