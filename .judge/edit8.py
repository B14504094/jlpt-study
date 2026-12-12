import sys,io,re
sys.path.insert(0,r'C:\Users\jacky\AppData\Local\Temp\claude\s\776848012360\scratchpad\py')
from edit import edit
p='src/lib/checkpoint.ts'
s=io.open(p,encoding='utf-8',newline='').read()
crlf='\r\n' in s; s=s.replace('\r\n','\n')
def cut(a,b):
    global s
    i=s.index(a); j=s.index(b,i); t=s[i:j]; s=s[:i]+s[j:]; return t
mut=cut("// ---------- reading distractors ----------","interface Target {")
kr=cut("export function kanjiReadingQuestion(","// ---------- readings of single kanji ----------")
single=cut("// ---------- readings of single kanji ----------","export function kanjiWritingQuestion(")
kw=cut("export function kanjiWritingQuestion(","/** kana reading → kanji that are read that way on their own")
hom=cut("/** kana reading → kanji that are read that way on their own","export function contextQuestion(")
cx=cut("export function contextQuestion(","function shuffledOptions(")
new='''// ---------- questions on a word's example sentence ----------

/** 漢字読み: how is the word read in its example sentence? The wrong readings are the judged ones. */
export function kanjiReadingQuestion(v: VocabItem, rng: Rng): McQuestion | undefined {
  const wrong = v.checked?.kr
  const t = wrong && findTarget(v)
  if (!t) return undefined
  const a = arrange(segsReading(t.mid), sample(wrong, MIN_WRONG, rng), rng)
  return {
    kind: 'mc',
    qid: `kr-${v.id}`,
    key: `kr:${v.id}`,
    variant: 'kanjiRead',
    section: 'kanjiReading',
    itemIds: [v.id],
    prompt: ja(v.example.furigana, { start: t.start, end: t.end, mode: 'nofuri' }),
    options: a.options.map((o) => ja(o)),
    answer: a.answer,
    translation: { en: v.example.en, zhHant: v.example.zhHant },
  }
}

/** 表記: how is the word written in its example sentence? The wrong spellings are the judged ones. */
export function kanjiWritingQuestion(v: VocabItem, rng: Rng): McQuestion | undefined {
  const wrong = v.checked?.kw
  const t = wrong && findTarget(v)
  if (!t) return undefined
  const a = arrange(segsText(t.mid), sample(wrong, MIN_WRONG, rng), rng)
  return {
    kind: 'mc',
    qid: `kw-${v.id}`,
    key: `kw:${v.id}`,
    variant: 'kanjiWrite',
    section: 'kanjiWriting',
    itemIds: [v.id],
    prompt: ja(v.example.furigana, { start: t.start, end: t.end, mode: 'kana' }),
    options: a.options.map((o) => ja(o)),
    answer: a.answer,
    translation: { en: v.example.en, zhHant: v.example.zhHant },
  }
}

/** 文脈規定: the example sentence with the word left out (after a cue, when the sentence alone is not enough). */
export function contextQuestion(v: VocabItem, rng: Rng): McQuestion | undefined {
  const wrong = v.checked?.cx
  const t = wrong && findTarget(v)
  if (!t) return undefined
  const a = arrange(wordFurigana(v.word, v.reading), sample(wrong, MIN_WRONG, rng), rng)
  return {
    kind: 'mc',
    qid: `cx-${v.id}`,
    key: `cx:${v.id}`,
    variant: 'context',
    section: 'context',
    itemIds: [v.id],
    prompt: ja((v.checked?.cue ?? '') + replaceRange(v.example.furigana, t.start, t.end, BLANK)),
    options: a.options.map((o) => ja(o)),
    answer: a.answer,
    translation: { en: v.example.en, zhHant: v.example.zhHant },
  }
}

'''
i=s.index("function shuffledOptions("); s=s[:i]+new+s[i:]
R=[
("interface Target {","/** Where a word stands in its example sentence. */\nexport interface Target {"),
("const bareOf =","export const bareOf ="),
("    qid: p.id,\n","    qid: p.id,\n    key: `para:${p.id}`,\n"),
("    qid: u.id,\n","    qid: u.id,\n    key: `usage:${u.id}`,\n"),
("    qid: w.id,\n","    qid: w.id,\n    key: `wf:${w.id}`,\n"),
("        qid: `${passage.id}-${i}`,\n","        qid: `${passage.id}-${i}`,\n        key: `read:${passage.id}:${i}`,\n"),
("(v) => kanjiReadingQuestion(v, vocab, rng))","(v) => kanjiReadingQuestion(v, rng))"),
("  const kanjiPool = [...kanjiCounts(vocab).keys()]\n  const homophones = homophoneKanji(vocab)\n",""),
("kanjiWritingQuestion(v, kanjiPool, homophones, rng, content.kanji)","kanjiWritingQuestion(v, rng)"),
("contextQuestion(v, vocab, rng)","contextQuestion(v, rng)"),
("kanjiReadingQuestion(v, content.vocab, rng)","kanjiReadingQuestion(v, rng)"),
("      if (!used.has(v.id)) qs.push(vocabMeaningQuestion(v, content.vocab, 'ja2m', rng))\n","      const q = used.has(v.id) ? undefined : vocabMeaningQuestion(v, 'ja2m', rng)\n      if (q) qs.push(q)\n"),
("  pickDistractors,\n  posGroup,\n",""),("  wordTxt,\n} from './questions.ts'","} from './questions.ts'"),
("import { sample, shuffle, type Rng }","import { MIN_WRONG } from './checked.ts'\nimport { sample, shuffle, type Rng }"),
]
for a,b in R:
    assert s.count(a)==1,(a,s.count(a)); s=s.replace(a,b)
io.open(p,'w',encoding='utf-8',newline='').write(s.replace('\n','\r\n') if crlf else s)

# raw option makers for the judges
kr=kr.replace("export function kanjiReadingQuestion(v: VocabItem, pool: readonly VocabItem[], rng: Rng): McQuestion | undefined {","/** Three wrong readings of a word in its example sentence, before anyone has judged them. */\nexport function rawReadings(v: VocabItem, pool: readonly VocabItem[], rng: Rng): string[] | undefined {")
kr=kr[:kr.index("  const arranged =")]+"  return sample([...wrong], 3, rng)\n}\n\n"
kw=kw.replace("export function kanjiWritingQuestion(","/** Three wrong spellings of a word in its example sentence, before anyone has judged them. */\nexport function rawSpellings(").replace("  /** A kanji the question is about (kanji drill): at least two wrong options replace it. */\n  drilled?: string,\n): McQuestion | undefined {","): string[] | undefined {")
kw=kw.replace("  const drilledPositions = drilled ? positions.filter((p) => [...surface][p] === drilled) : []\n","").replace("  let onDrilled = 0\n","").replace("    // The drilled kanji itself is replaced in at least two of the three wrong options.\n    const forced = drilledPositions.length > 0 && onDrilled < 2\n    const pos = forced ? drilledPositions[Math.floor(rng() * drilledPositions.length)] : positions[Math.floor(rng() * positions.length)]\n","    const pos = positions[Math.floor(rng() * positions.length)]\n").replace("    const before = wrong.size\n","").replace("    if (forced && wrong.size > before) onDrilled++\n","")
kw=kw[:kw.index("  const arranged =")]+"  return [...wrong]\n}\n\n"
assert 'drilled' not in kw
raw='''/**
 * Wrong readings and wrong spellings made up by rule: candidates for the judges (candidates.ts), never shown by the
 * app before two judges have passed them.
 */
import type { Kanji, VocabItem } from '../../src/data/schema.ts'
import { acceptedTargetReadings, bareOf, findTarget, repeatsTarget } from '../../src/lib/checkpoint.ts'
import { KANJI_RE, parseFurigana, segsReading, segsText } from '../../src/lib/furigana.ts'
import { sample, shuffle, type Rng } from '../../src/lib/rng.ts'

'''+mut+kr+single+kw+hom
io.open('scripts/judge/raw.ts','w',encoding='utf-8',newline='').write(raw.rstrip('\n')+'\n')

edit('scripts/judge/candidates.ts',[
("import { acceptedTargetReadings, findTarget, homophoneKanji, kanjiCounts, kanjiReadingQuestion, kanjiWritingQuestion, repeatsTarget } from '../../src/lib/checkpoint.ts'\n","import { acceptedTargetReadings, findTarget, kanjiCounts, repeatsTarget } from '../../src/lib/checkpoint.ts'\nimport { homophoneKanji, rawReadings, rawSpellings } from './raw.ts'\n"),
("    const q = kanjiReadingQuestion(item, words, rngOf(`kr${i}${item.id}`))\n    if (!q) return []\n    q.options.forEach((o, k) => k !== q.answer && o.t === 'ja' && seen.add(o.furi))\n","    const more = rawReadings(item, words, rngOf(`kr${i}${item.id}`))\n    if (!more) return []\n    for (const x of more) seen.add(x)\n"),
("    const q = kanjiWritingQuestion(item, pool.kanji, pool.homophones, rngOf(`kw${i}${item.id}`), kanji)\n    if (!q) return []\n    q.options.forEach((o, k) => k !== q.answer && o.t === 'ja' && seen.add(o.furi))\n","    const more = rawSpellings(item, pool.kanji, pool.homophones, rngOf(`kw${i}${item.id}`), kanji)\n    if (!more) return []\n    for (const x of more) seen.add(x)\n"),
])
edit('src/data/schema.ts',[
("export type VocabItem = z.infer<typeof VocabItemSchema>\n","/** `checked`: the judged wrong options (src/lib/checked.ts), added when the data is loaded; not in the files. */\nexport type VocabItem = z.infer<typeof VocabItemSchema> & { checked?: CheckedVocab }\n"),
("export type GrammarPoint = z.infer<typeof GrammarPointSchema>\n","export type GrammarPoint = z.infer<typeof GrammarPointSchema> & { checked?: CheckedGrammar }\n"),
("export type Kanji = z.infer<typeof KanjiSchema>\n","export type Kanji = z.infer<typeof KanjiSchema> & { checked?: CheckedKanji }\n"),
])
