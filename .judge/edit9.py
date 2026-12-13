import sys,io
sys.path.insert(0,r'C:\Users\jacky\AppData\Local\Temp\claude\s\776848012360\scratchpad\py')
from edit import edit
def cutedit(p,pairs,cuts=()):
    s=io.open(p,encoding='utf-8',newline='').read(); crlf='\r\n' in s; s=s.replace('\r\n','\n')
    for a,b,new in cuts:
        assert s.count(a)==1,(p,a[:60],s.count(a)); i=s.index(a); j=s.index(b,i); s=s[:i]+new+s[j:]
    for a,b in pairs:
        assert s.count(a)==1,(p,a[:80],s.count(a)); s=s.replace(a,b)
    io.open(p,'w',encoding='utf-8',newline='').write(s.replace('\n','\r\n') if crlf else s)

cutedit('src/data/schema.ts',[("import { ADJ_FORMS, VERB_FORMS } from '../lib/conjugate.ts'\n","import type { CheckedGrammar, CheckedKanji, CheckedVocab } from '../lib/checked.ts'\nimport { ADJ_FORMS, VERB_FORMS } from '../lib/conjugate.ts'\n")])

# ---------- questions.ts ----------
cutedit('src/lib/questions.ts',[
("const qid = (prefix: string) => `${prefix}-${++counter}`\n\n// ---------- vocabulary","""const qid = (prefix: string) => `${prefix}-${++counter}`

/** The answer among three of its judged wrong options. */
function arrangeChecked<T>(answer: T, checked: readonly T[] | undefined, rng: Rng) {
  return checked && checked.length >= MIN_WRONG ? arrange(answer, sample(checked, MIN_WRONG, rng), rng) : undefined
}

// ---------- vocabulary"""),
("import { sample, shuffle, type Rng } from './rng.ts'\n","import { MIN_WRONG, type WordOption } from './checked.ts'\nimport { sample, shuffle, type Rng } from './rng.ts'\n"),
("  if (wantMatch) questions.push(matchQuestion(lesson, rng))\n","  if (wantMatch) questions.push(matchQuestion(lesson, rng))\n"),
("  lesson: readonly VocabItem[],\n  pool: readonly VocabItem[],\n  opts: VocabSessionOptions,\n","  lesson: readonly VocabItem[],\n  opts: VocabSessionOptions,\n"),
("made = vocabListenQuestion(item, pool, rng)","made = vocabListenQuestion(item, rng)"),
("made = vocabMeaningQuestion(item, pool, kind, rng)","made = vocabMeaningQuestion(item, kind, rng)"),
("    questions.push(made ?? vocabMeaningQuestion(item, pool, 'ja2m', rng))\n","    questions.push(made ?? flashQuestion(item.id))\n"),
("    if (!chosen.some((c) => sharesMeaning(c, it) || c.word === it.word)) chosen.push(it)\n","    // Words two judges found easy to mix up, and words that share a gloss, are never in one game.\n    if (!chosen.some((c) => sharesMeaning(c, it) || c.word === it.word || !!c.checked?.clash?.includes(it.id) || !!it.checked?.clash?.includes(c.id))) chosen.push(it)\n"),
("  const idx = shuffle([0, 1, 2, 3], rng)\n  return {\n    kind: 'mc',\n    qid: qid('fill'),\n","  const idx = shuffle([0, 1, 2, 3], rng)\n  return {\n    kind: 'mc',\n    qid: qid('fill'),\n    key: `fill:${point.id}:${point.fill.indexOf(fill)}`,\n"),
("export function grammarOrderQuestion(point: GrammarPoint, order: GrammarOrder, rng: Rng): OrderQuestion {\n","""/** ★: the slot asked about has the same piece in every good order of the sentence. */
export function grammarOrderQuestion(point: GrammarPoint, order: GrammarOrder, rng: Rng): OrderQuestion | undefined {
  const stars = point.checked?.order?.[point.order.indexOf(order)]?.star ?? []
  if (!stars.length) return undefined
  // The exam mostly puts ★ in the middle.
  const middle = stars.filter((s) => s === 1 || s === 2)
"""),
("  const starSlot = rng() < 0.5 ? 1 : 2\n","  const from = middle.length ? middle : stars\n  const starSlot = from[Math.floor(rng() * from.length)]\n"),
("    qid: qid('order'),\n","    qid: qid('order'),\n    key: `order:${point.id}:${point.order.indexOf(order)}`,\n"),
("  pool: readonly GrammarPoint[],\n  opts: { size?: number },\n","  opts: { size?: number },\n"),
("  for (const x of orders.slice(0, orderShare)) questions.push(grammarOrderQuestion(x.p, x.o, rng))\n  if (pool.length >= 4) {\n    for (const p of sample(lesson, 2, rng)) questions.push(grammarPatternQuestion(p, pool, rng))\n  }\n",
"""  for (const x of orders.slice(0, orderShare)) {
    const q = grammarOrderQuestion(x.p, x.o, rng)
    if (q) questions.push(q)
  }
  for (const p of sample(lesson, 2, rng)) {
    const q = grammarPatternQuestion(p, rng)
    if (q) questions.push(q)
  }
"""),
],[
("/**\n * Wrong choices for a vocabulary question: same level pool","/** Put the answer among the distractors",""),
("export function vocabMeaningQuestion(","export function canTypeReading(","""/** A word and its meaning, or a meaning and its word: the wrong options are the judged ones. */
export function vocabMeaningQuestion(item: VocabItem, dir: 'ja2m' | 'm2ja', rng: Rng): McQuestion | undefined {
  const self: WordOption = { ja: wordFurigana(item.word, item.reading), meaning: meaningText(item) }
  const arranged = arrangeChecked(self, item.checked?.m, rng)
  return (
    arranged && {
      kind: 'mc',
      qid: qid(dir),
      key: `m:${item.id}`,
      variant: dir,
      itemIds: [item.id],
      prompt: dir === 'ja2m' ? wordTxt(item) : loc(meaningText(item)),
      options: arranged.options.map((o) => (dir === 'ja2m' ? loc(o.meaning) : ja(o.ja))),
      answer: arranged.answer,
    }
  )
}

export function vocabListenQuestion(item: VocabItem, rng: Rng): McQuestion | undefined {
  const arranged = arrangeChecked(meaningText(item), item.checked?.m.map((o) => o.meaning), rng)
  return (
    arranged && {
      kind: 'mc',
      qid: qid('listen'),
      key: `m:${item.id}`,
      variant: 'listen',
      itemIds: [item.id],
      audio: item.reading,
      options: arranged.options.map((o) => loc(o)),
      answer: arranged.answer,
    }
  )
}

"""),
("export function grammarPatternQuestion(","export function buildGrammarSession(","""/** What does the pattern mean? The wrong meanings are the judged ones. */
export function grammarPatternQuestion(point: GrammarPoint, rng: Rng): McQuestion | undefined {
  const arranged = arrangeChecked(point.meaning, point.checked?.pattern, rng)
  return (
    arranged && {
      kind: 'mc',
      qid: qid('pattern'),
      key: `pattern:${point.id}`,
      variant: 'pattern',
      itemIds: [point.id],
      prompt: ja(point.pattern),
      options: arranged.options.map((m) => loc(m)),
      answer: arranged.answer,
    }
  )
}

"""),
])
