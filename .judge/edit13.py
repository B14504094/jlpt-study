exec(open('.judge/edit10.py',encoding='utf-8').read().split("cutedit('src/lib/questions.ts',cuts=[")[0])
s=io.open('src/lib/conjLessons.ts',encoding='utf-8',newline='').read()
import re
m=re.search(r"import \{[^}]*\} from './conjDrill.ts'",s); print(m.group(0)[:200])
s=s.replace(m.group(0),m.group(0).replace("conjId,","conjId, conjKey,",1) if 'conjId,' in m.group(0) else m.group(0),1)
io.open('src/lib/conjLessons.ts','w',encoding='utf-8',newline='').write(s)
cutedit('src/lib/questions.ts',[("GrammarOrder, GrammarPoint, Localized, Pos,","GrammarOrder, GrammarPoint, Pos,")])
s=io.open('scripts/coverage.ts',encoding='utf-8',newline='').read(); s=re.sub(r"import \{ mulberry32 \} from '[^']*'\r?\n","",s); io.open('scripts/coverage.ts','w',encoding='utf-8',newline='').write(s)
cutedit('tests/helpers.ts',[
("/** The published N5 data, so","""const CODES = ['n5', 'n4', 'n3', 'n2', 'n1'] as const
let lookup: Lookup | undefined
const raw = {
  vocab: (c: string) => read(`vocab/${c}.json`) as VocabItem[],
  grammar: (c: string) => (read(`grammar/${c}.json`) as { points: GrammarPoint[] }).points,
  kanji: (c: string) => (read(`kanji/${c}.json`) as { kanji: Kanji[] }).kanji,
}
const everything = (): Lookup =>
  (lookup ??= {
    vocab: new Map(CODES.flatMap(raw.vocab).map((v) => [v.id, v])),
    grammar: new Map(CODES.flatMap(raw.grammar).map((p) => [p.id, p])),
    kanji: new Map(CODES.flatMap(raw.kanji).map((k) => [k.id, k])),
  })

/** The judged option sets of a level, as scripts/vite-lesson-data.ts adds them to the items. */
export const checkedFile = (level: string): CheckedFile => {
  const path = `checked/${level.toLowerCase()}.json`
  return existsSync(fileURLToPath(new URL(`../src/data/${path}`, import.meta.url))) ? (read(path) as CheckedFile) : { vocab: {}, grammar: {}, kanji: {} }
}
export const withCheckedVocab = (vs: readonly VocabItem[], level: string): VocabItem[] => {
  const f = checkedFile(level).vocab
  return vs.map((v) => (f[v.id] ? { ...v, checked: expandVocab(v, f[v.id], everything()) } : v))
}
export const withCheckedGrammar = (ps: readonly GrammarPoint[], level: string): GrammarPoint[] => {
  const f = checkedFile(level).grammar
  return ps.map((p) => (f[p.id] ? { ...p, checked: expandGrammar(f[p.id], everything()) } : p))
}
export const withCheckedKanji = (ks: readonly Kanji[], level: string): Kanji[] => {
  const f = checkedFile(level).kanji
  return ks.map((k) => (f[k.id] ? { ...k, checked: expandKanji(f[k.id], everything()) } : k))
}

/** The published N5 data, so"""),
("  vocab: z.array(VocabItemSchema).parse(read('vocab/n5.json')),\n  grammar: GrammarFileSchema.parse(read('grammar/n5.json')).points,\n","  vocab: withCheckedVocab(z.array(VocabItemSchema).parse(read('vocab/n5.json')), 'N5'),\n  grammar: withCheckedGrammar(GrammarFileSchema.parse(read('grammar/n5.json')).points, 'N5'),\n"),
("    vocab: readT<import('../src/data/schema.ts').VocabItem[]>(`vocab/${c}.json`),\n    grammar: readT<{ points: import('../src/data/schema.ts').GrammarPoint[] }>(`grammar/${c}.json`).points,\n","    vocab: withCheckedVocab(raw.vocab(c), l),\n    grammar: withCheckedGrammar(raw.grammar(c), l),\n"),
("    kanji: readT<{ kanji: import('../src/data/schema.ts').Kanji[] }>(`kanji/${c}.json`).kanji,\n","    kanji: withCheckedKanji(raw.kanji(c), l),\n"),
("import { CheckpointDataSchema, GrammarFileSchema, VocabItemSchema } from '../src/data/schema.ts'\n","import { CheckpointDataSchema, GrammarFileSchema, VocabItemSchema, type GrammarPoint, type Kanji, type VocabItem } from '../src/data/schema.ts'\nimport { expandGrammar, expandKanji, expandVocab, type CheckedFile, type Lookup } from '../src/lib/checked.ts'\n"),
("import { readFileSync } from 'node:fs'","import { existsSync, readFileSync } from 'node:fs'"),
])
