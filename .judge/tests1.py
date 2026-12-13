"""Tests: the new signatures, and the option rules checked on the judged sets."""
import re

def edit(path, *steps):
    raw = open(path, encoding='utf-8', newline='').read()
    nl = '\r\n' if '\r\n' in raw else '\n'
    s = raw.replace('\r\n', '\n')
    for st in steps:
        old, new = st[0], st[1]
        if isinstance(old, re.Pattern):
            s, n = old.subn(new, s)
        else:
            n = s.count(old)
            s = s.replace(old, new)
        want = st[2] if len(st) > 2 else 1
        if want == '+' and n == 0 or want != '+' and n != want:
            raise SystemExit(f'{path}: {n} x {str(old)[:90]}')
    open(path, 'w', encoding='utf-8', newline='').write(s.replace('\n', nl))

def span(path, start, end, new):
    """Replaces from `start` up to (not including) `end`."""
    raw = open(path, encoding='utf-8', newline='').read()
    nl = '\r\n' if '\r\n' in raw else '\n'
    s = raw.replace('\r\n', '\n')
    a = s.index(start)
    b = s.index(end, a + 1)
    s = s[:a] + new + s[b:]
    open(path, 'w', encoding='utf-8', newline='').write(s.replace('\n', nl))

# ---------- checkpoint ----------
edit('tests/checkpoint.test.ts',
     ("  mutateReading,\n", ""),
     ("import { dataFile, levelFiles, mc, n5, txt } from './helpers.ts'\n", "import { mutateReading } from '../scripts/judge/raw.ts'\nimport { dataFile, levelFiles, mc, n5, txt } from './helpers.ts'\n"))

# ---------- conjDrill ----------
edit('tests/conjDrill.test.ts',
     ("import { buildMistakesSession, buildReviewSession, isKnownItem } from '../src/lib/questions.ts'\n",
      "import { buildMistakesPractice } from '../src/lib/practiceSession.ts'\nimport { buildReviewSession, isKnownItem } from '../src/lib/questions.ts'\n"),
     ("buildMistakesSession(ids, lookup, { listen: false }, mulberry32(1))", "buildMistakesPractice(ids, lookup, { prefs: { voice: false } }, mulberry32(1))"))

# ---------- hands-on ----------
edit('tests/hands-on.test.ts',
     ("import { kanjiShareMeaning, speedKanji,", "import { speedKanji,"),
     ("partsQuestion(k, parts, files.N5.kanji, mulberry32(1))", "partsQuestion(k, parts, mulberry32(1))"),
     ("        const taught = kanji.filter((k) => k.lesson <= lesson)\n        for (const k of kanji.filter((x) => x.lesson === lesson)) {\n", "        for (const k of kanji.filter((x) => x.lesson === lesson)) {\n"),
     ("partsQuestion(k, parts, taught, mulberry32(k.id.length * 31 + lesson))", "partsQuestion(k, parts, mulberry32(k.id.length * 31 + lesson))"),
     ("buildKanjiPractice(lesson, kanji, vocab, {", "buildKanjiPractice(lesson, vocab, {"),
     ("vocabPool: () => [], ", ""),
     ("""          const w = byId.get(it.itemId)!
          const own = JSON.stringify((it.options ?? [it.claim])[it.options ? it.answer : 0])
          if (it.options) {
            const other = pool.find((o) => JSON.stringify(speedVocabMeaning(o)) === JSON.stringify(it.options![1 - it.answer]))!
            expect(other.id).not.toBe(w.id)
            expect(sharesMeaning(w, other)).toBe(false)
            expect(own).toBe(JSON.stringify(speedVocabMeaning(w)))
          } else if (it.answer === 1) {
            const other = pool.find((o) => JSON.stringify(speedVocabMeaning(o)) === JSON.stringify(it.claim))!
            expect(sharesMeaning(w, other)).toBe(false)
          } else expect(JSON.stringify(it.claim)).toBe(JSON.stringify(speedVocabMeaning(w)))
""", """          const w = byId.get(it.itemId)!
          const right = it.options ? it.options[it.answer] : it.answer === 0 ? it.claim : undefined
          const wrong = it.options ? it.options[1 - it.answer] : it.answer === 1 ? it.claim : undefined
          if (right) expect(right).toEqual(meaningText(w))
          // A wrong meaning is always one the judges passed for this word.
          if (wrong) expect(w.checked!.m.map((o) => o.meaning)).toContainEqual(wrong)
"""),
     ("""          const other = pool.find((o) => o.id !== k.id && JSON.stringify(kanjiMeaningOf(o)) === JSON.stringify(shown))
          expect(other && kanjiShareMeaning(k, other)).toBeFalsy()
""", """          expect(shown).not.toEqual(kanjiMeaning(k))
          expect(k.checked!.m).toContainEqual(shown)
"""),
     ("const speedVocabMeaning = (w: VocabItem) => meaningText(w)\nconst kanjiMeaningOf = (k: Kanji) => kanjiMeaning(k)\n\n", ""))

# ---------- jlpt-format ----------
edit('tests/jlpt-format.test.ts',
     ("buildVocabPractice(d.vocab.filter((v) => v.lesson === lesson), d.vocab, {", "buildVocabPractice(d.vocab.filter((v) => v.lesson === lesson), {", 2),
     ("buildGrammarPractice(d.grammar.filter((p) => p.lesson === lesson), d.grammar, {", "buildGrammarPractice(d.grammar.filter((p) => p.lesson === lesson), {"),
     ("buildKanjiPractice(lessonKanji, d.kanji, words, {", "buildKanjiPractice(lessonKanji, words, {"))

# ---------- modules ----------
edit('tests/modules.test.ts',
     ("import { n5, txt } from './helpers.ts'\n", "import { n5, txt, withCheckedKanji, withCheckedVocab } from './helpers.ts'\n"),
     ("  const pool = kanjiFile.kanji\n", "  const pool = withCheckedKanji(kanjiFile.kanji, 'N5')\n"),
     ("kanjiMeaningQuestion(k, pool, mulberry32(k.strokes))", "kanjiMeaningQuestion(k, mulberry32(k.strokes))"),
     ("kanjiFillQuestion(k, pool, vocabById, mulberry32(9))", "kanjiFillQuestion(k, vocabById, mulberry32(9))"),
     ("buildKanjiSession(lesson, pool, vocabById, mulberry32(5))", "buildKanjiSession(lesson, vocabById, mulberry32(5))"),
     ("mockSupply(content, mulberry32(1))", "mockSupply(content)", 2))

# ---------- practice-types ----------
edit('tests/practice-types.test.ts',
     ("import { stripFurigana } from '../src/lib/furigana.ts'\n", "import { stripFurigana } from '../src/lib/furigana.ts'\nimport { closeMeaning } from '../src/lib/meaning.ts'\n"),
     ("import type { GrammarFill, GrammarPoint, VocabItem } from '../src/data/schema.ts'\n", "import type { GrammarFill, GrammarPoint } from '../src/data/schema.ts'\n"),
     ("  closeMeaning,\n", ""),
     ("  oddReason,\n", ""),
     ("  lastVerb,\n", "  lastVerb,\n"),
     ("  mayAlsoFit,\n", "  mayAlsoFit,\n"),
     ("  spotQuestion,\n", "  spotChoices,\n  spotQuestion,\n  spotWith,\n"),
     ("  transformQuestion,\n  typedClozeQuestion,\n", "  transformQuestion,\n  transformTargets,\n  typedClozeWith,\n"),
     ("import { levelFiles } from './helpers.ts'\n", "import type { StepCtx } from '../src/lib/practiceGen.ts'\nimport { levelFiles } from './helpers.ts'\n"),
     ("""    for (let seed = 1; seed <= 30; seed++) {
      const q = spotQuestion(point(N5.grammar[0].id), f, mulberry32(seed))!
      expect(stripFurigana(q.parts[q.answer])).toMatch(/^や/)
    }
""", """    expect(spotChoices(f)).toEqual([3])
    expect(stripFurigana(spotWith(point(N5.grammar[0].id), f, 'や')!.parts.join(''))).toContain('中国語や話せます')
  })

  it('uses only the wrong choices the judges passed', () => {
    const p = N5.grammar[0]
    const f = p.fill[0]
    const wrong = [0, 1, 2, 3].filter((i) => i !== f.answer)
    expect(spotQuestion({ ...p, checked: undefined }, f, mulberry32(1))).toBeUndefined()
    expect(spotQuestion({ ...p, checked: { pattern: [], order: [], typed: {}, rewrite: {}, spot: {} } }, f, mulberry32(1))).toBeUndefined()
    const one = { ...p, checked: { pattern: [], order: [], typed: {}, rewrite: {}, spot: { '0': [wrong[1]] } } }
    for (let seed = 1; seed <= 20; seed++) {
      const q = spotQuestion(one, f, mulberry32(seed))!
      expect(q.parts).toEqual(spotWith(p, f, f.options[wrong[1]])!.parts)
    }
"""),
     ("""    for (let seed = 1; seed <= 20; seed++) {
      const q = spotQuestion(N5.grammar[0], f, mulberry32(seed))!
      for (const part""", """    for (const n of [1, 2, 3]) {
      const q = spotWith(N5.grammar[0], f, f.options[n])!
      for (const part"""),
     ("typedClozeQuestion(N5.grammar[0], ", "typedClozeWith(N5.grammar[0], ", 3),
     ("""    for (let seed = 1; seed <= 40; seed++) {
      const q = transformQuestion(sentence('{明日|あした}、うちで{晩|ばん}ご{飯|はん}を{食|た}べます。'), ctx, verbs('食べる'), mulberry32(seed))
      expect(q?.reading).not.toMatch(/ました$/)
    }
""", """    const tomorrow = sentence('{明日|あした}、うちで{晩|ばん}ご{飯|はん}を{食|た}べます。')
    expect(all(tomorrow, ctx, '食べる').length).toBeGreaterThan(0)
    for (const reading of all(tomorrow, ctx, '食べる')) expect(reading).not.toMatch(/ました$/)
"""),
     ("expect(transformQuestion(sentence('{昨日|きのう}、{本|ほん}を{読|よ}みます。'), ctx, verbs('読む'), mulberry32(1))).toBeUndefined()", "expect(all(sentence('{昨日|きのう}、{本|ほん}を{読|よ}みます。'), ctx, '読む')).toEqual([])"),
     ("expect(transformQuestion(sentence('{毎日|まいにち}{本|ほん}を{読|よ}みます。'), early, verbs('読む'), mulberry32(1))).toBeUndefined()", "expect(all(sentence('{毎日|まいにち}{本|ほん}を{読|よ}みます。'), early, '読む')).toEqual([])"),
     ("describe('sentence transformation', () => {\n", """describe('sentence transformation', () => {
  /** The readings of every form a sentence could be rewritten into at this step. */
  const all = (s: BankSentence, ctx: StepCtx, w: string) => transformTargets(s, ctx, verbs(w)).map((t) => transformQuestion(s, t, verbs(w)[0])!.reading)

"""))
span('tests/practice-types.test.ts', "describe('odd one out', () => {", "describe('words by ear', () => {", """describe('not in the category', () => {
  it('names the category, and takes its words from the judged set only', () => {
    const item = word('父')
    expect(oddQuestion({ ...item, checked: undefined }, mulberry32(1))).toBeUndefined()
    const checked = { m: [], odd: { tag: 'family' as const, in: ['{母|はは}', '{兄|あに}', '{姉|あね}'], out: ['{机|つくえ}', '{雨|あめ}'] } }
    for (let seed = 1; seed <= 30; seed++) {
      const q = oddQuestion({ ...item, checked }, mulberry32(seed))!
      const shown = q.options.map((o) => (o.t === 'ja' ? o.furi : ''))
      expect(new Set(shown).size).toBe(4)
      expect(checked.odd.out).toContain(shown[q.answer])
      expect(shown.filter((x) => checked.odd.out.includes(x))).toHaveLength(1)
      for (const x of shown) expect([...checked.odd.in, ...checked.odd.out, '{父|ちち}']).toContain(x)
      // The question says which category, so there is no other way to sort the four words.
      expect(q.ask!.en.toLowerCase()).toContain('family')
      expect(q.ask!.zhHant).toContain('家')
    }
  })

  it('needs two more members and one word outside', () => {
    const item = word('父')
    expect(oddQuestion({ ...item, checked: { m: [], odd: { tag: 'family', in: ['{母|はは}'], out: ['{机|つくえ}'] } } }, mulberry32(1))).toBeUndefined()
    expect(oddQuestion({ ...item, checked: { m: [], odd: { tag: 'family', in: ['{母|はは}', '{兄|あに}'], out: [] } } }, mulberry32(1))).toBeUndefined()
  })
})

describe('closest meaning', () => {
  it('needs the main meaning shared in both languages (regression: そこ / あそこ, 千 / 一)', () => {
    expect(closeMeaning(word('お父さん'), word('父'))).toBeDefined()
    expect(closeMeaning(word('千'), word('一'))).toBeUndefined()
    // そこ and あそこ share "there" in the glosses, but ko-so-a-do words point at different places: never asked.
    for (const w of ['そこ', 'あそこ', 'これ', '千']) expect(synonymQuestion(word(w), mulberry32(1)), w).toBeUndefined()
  })

  it('shows the judged answer and judged wrong options, or nothing', () => {
    const item = word('お父さん')
    expect(synonymQuestion({ ...item, checked: undefined }, mulberry32(2))).toBeUndefined()
    const sy = { a: '{父|ちち}', meaning: { en: 'father', zhHant: '父親' }, w: ['{机|つくえ}', '{雨|あめ}', '{駅|えき}'] }
    const q = synonymQuestion({ ...item, checked: { m: [], sy } }, mulberry32(2))!
    expect(q.options[q.answer]).toEqual({ t: 'ja', furi: '{父|ちち}' })
    expect(q.explain!.en).toContain('father')
    expect(synonymQuestion({ ...item, checked: { m: [], sy: { ...sy, w: sy.w.slice(1) } } }, mulberry32(2))).toBeUndefined()
  })
})

""")

# ---------- questions ----------
Q = 'tests/questions.test.ts'
edit(Q,
     ("  buildGrammarSession,\n  buildMistakesSession,\n  buildReviewSession,\n  buildVocabSession,\n", "  buildReviewSession,\n"),
     ("  pickDistractors,\n  posGroup,\n", "  sharesMeaning,\n"),
     ("import { mulberry32 } from '../src/lib/rng.ts'\n", "import { buildGrammarPractice, buildMistakesPractice, buildVocabPractice, type PracticeOptions } from '../src/lib/practiceSession.ts'\nimport { mulberry32 } from '../src/lib/rng.ts'\n"),
     ("import { n5, txt } from './helpers.ts'\n", "import { checkedFile, n5, txt } from './helpers.ts'\n"),
     (", vocabPool: () => vocab }", " }"),
     ("const withoutIds =", "const prefs = (voice: boolean, more: Partial<PracticeOptions> = {}): PracticeOptions => ({ prefs: { voice }, ...more })\nconst withoutIds ="),
     ("vocabMeaningQuestion(item, vocab, dir, rng)", "vocabMeaningQuestion(item, dir, rng)!"),
     (re.compile(r"buildVocabSession\((items|lesson\(\d\)|\[\]), vocab, \{ listen: (true|false)(?:, ((?:size: \d+|known)))? \}, "),
      lambda m: f"buildVocabPractice({m[1]}, prefs({m[2]}" + (f", {{ {m[3]} }}" if m[3] else "") + "), ", '+'),
     ("buildGrammarSession(points, grammar, {}, mulberry32(n))", "buildGrammarPractice(points, prefs(true), mulberry32(n))"),
     ("buildMistakesSession(many, lookup, { listen: false }, mulberry32(4))", "buildMistakesPractice(many, lookup, prefs(false), mulberry32(4))"),
     ("buildMistakesSession([], lookup, { listen: true }, mulberry32(4))", "buildMistakesPractice([], lookup, prefs(true), mulberry32(4))"),
     ("grammarPatternQuestion(p, grammar, rng)", "grammarPatternQuestion(p, rng)!"),
     ("grammarOrderQuestion(p, o, rng)\n", "grammarOrderQuestion(p, o, rng)\n        if (!q) continue\n        made++\n"),
     ("        expect([1, 2]).toContain(q.starSlot)\n        expect(q.pieces[q.answer]).toBe(o.pieces[q.starSlot])\n      }\n    }\n",
      "        // The piece under ★ is the same in every good order.\n        expect(p.checked!.order[p.order.indexOf(o)].star).toContain(q.starSlot)\n        expect(q.pieces[q.answer]).toBe(o.pieces[q.starSlot])\n      }\n    }\n    expect(made).toBeGreaterThan(grammar.length)\n"),
     ("slots rebuild the sentence', () => {\n    const rng = mulberry32(6)\n", "slots rebuild the sentence', () => {\n    const rng = mulberry32(6)\n    let made = 0\n"))
span(Q, "  it('takes distractors from the same part-of-speech group, never a synonym', () => {", "  it('builds a 10–15 question session", """  it('keeps a judged set of other words for every word, none of them a synonym', () => {
    const sets = checkedFile('N5').vocab
    for (const item of vocab) {
      const ids = sets[item.id]?.m ?? []
      expect(ids.length, `${item.id} ${item.word}`).toBeGreaterThanOrEqual(3)
      expect(new Set(ids).size).toBe(ids.length)
      for (const d of ids.map((id) => byId.get(id)!)) {
        expect(d.word).not.toBe(item.word)
        expect(sharesMeaning(d, item), `${item.word} / ${d.word}`).toBe(false)
      }
    }
  })

  it('asks nothing about a word without a judged set (no random options)', () => {
    const bare = { ...vocab[0], checked: undefined }
    expect(vocabMeaningQuestion(bare, 'ja2m', mulberry32(1))).toBeUndefined()
    expect(vocabMeaningQuestion({ ...vocab[0], checked: { m: vocab[0].checked!.m.slice(0, 2) } }, 'ja2m', mulberry32(1))).toBeUndefined()
    expect(grammarPatternQuestion({ ...grammar[0], checked: undefined }, mulberry32(1))).toBeUndefined()
    expect(grammarOrderQuestion({ ...grammar[0], checked: undefined }, grammar[0].order[0], mulberry32(1))).toBeUndefined()
  })

""")

# ---------- regress-exercises ----------
R = 'tests/regress-exercises.test.ts'
edit(R,
     ("  contextQuestion,\n  homophoneKanji,\n  kanjiCandidates,\n  kanjiCounts,\n", "  contextQuestion,\n  kanjiCandidates,\n"),
     ("import { txt } from './helpers.ts'\n", "import { txt, withCheckedGrammar, withCheckedKanji, withCheckedVocab } from './helpers.ts'\n"),
     ("read(`vocab/${l}.json`) as VocabItem[]]", "withCheckedVocab(read(`vocab/${l}.json`) as VocabItem[], l)]"),
     ("(read(`grammar/${l}.json`) as { points: GrammarPoint[] }).points]", "withCheckedGrammar((read(`grammar/${l}.json`) as { points: GrammarPoint[] }).points, l)]"),
     ("(read(`kanji/${l}.json`) as { kanji: Kanji[] }).kanji]", "withCheckedKanji((read(`kanji/${l}.json`) as { kanji: Kanji[] }).kanji, l)]"),
     (re.compile(r"kanjiReadingQuestion\((\w+), (?:vocabBy\.n3|pool|vocab), "), r"kanjiReadingQuestion(\1, ", '+'),
     ("contextQuestion(v, pool, ", "contextQuestion(v, "),
     (re.compile(r"kanjiWritingQuestion\(v, kanjiPool, homophones, "), "kanjiWritingQuestion(v, ", 2),
     (re.compile(r"\n *const kanjiPool = \[[^\n]*\n *const homophones = [^\n]*"), "", 2),
     (re.compile(r"      const v = item\(id\)\n      const pool = vocabBy\[levelOf\(id\)\]\n"), "      const v = item(id)\n", '+'),
     ("    const v = item(id)\n    const pool = vocabBy[levelOf(id)]\n", "    const v = item(id)\n"),
     ("    const pool = grammarBy[levelOf(target)]\n    const q = grammarPatternQuestion(point(target), pool, mulberry32(seed))\n", "    const q = grammarPatternQuestion(point(target), mulberry32(seed))!\n"),
     ("grammarPatternQuestion(p, pool, mulberry32(5))", "grammarPatternQuestion(p, mulberry32(5))!"),
     ("kanjiMeaningQuestion(k, pool, ", "kanjiMeaningQuestion(k, ", 2))

# ---------- regress-logic ----------
G = 'tests/regress-logic.test.ts'
edit(G,
     ("  kanjiCandidates,\n  kanjiCounts,\n  kanjiWritingQuestion,\n  homophoneKanji,\n  mutateReading,\n", "  kanjiCandidates,\n"),
     ("import { matchQuestion, pickDistractors, sharesMeaning } from '../src/lib/questions.ts'\n", "import { matchQuestion, sharesMeaning } from '../src/lib/questions.ts'\n"),
     ("import { n5 } from './helpers.ts'\n", "import { writingCandidates, writingPoolOf } from '../scripts/judge/candidates.ts'\nimport { mutateReading } from '../scripts/judge/raw.ts'\nimport { checkedFile, n5, withCheckedKanji, withCheckedVocab } from './helpers.ts'\n"),
     ("=> z.array(VocabItemSchema).parse(read(`vocab/${lv}.json`))", "=> withCheckedVocab(z.array(VocabItemSchema).parse(read(`vocab/${lv}.json`)), lv)"),
     ("=> KanjiFileSchema.parse(read(`kanji/${lv}.json`)).kanji", "=> withCheckedKanji(KanjiFileSchema.parse(read(`kanji/${lv}.json`)).kanji, lv)"),
     ("""  it('pickDistractors never draws the partner, and still finds three options', () => {
    for (const [a, b] of PAIRS) {
      const level = a.slice(0, 2)
      const pool = vocabBy[level]
      for (let seed = 1; seed <= 25; seed++) {
        const opts = pickDistractors(byId(a), pool, 3, mulberry32(seed))
        expect(opts.map((o) => o.id), `${a} seed ${seed}`).not.toContain(b)
        expect(opts).toHaveLength(3)
      }
    }
""", """  it('the judged sets never hold the partner, and still have three options', () => {
    for (const [a, b] of PAIRS) {
      for (const [x, y] of [[a, b], [b, a]]) {
        const m = checkedFile(x.slice(0, 2)).vocab[x]?.m ?? []
        expect(m.length, x).toBeGreaterThanOrEqual(3)
        expect(m, x).not.toContain(y)
      }
    }
"""),
     ("""    const pool = [...kanjiCounts(vocabBy.n4).keys()]
    let wrong = 0
    let homophone = 0
    for (let seed = 1; seed <= 60; seed++) {
      const q = kanjiWritingQuestion(v, pool, homophoneKanji(vocabBy.n4), mulberry32(seed), kanji)
      if (!q) continue
      const opts = q.options.map((o) => (o.t === 'ja' ? o.furi : ''))
      opts.forEach((o, i) => {
        if (i === q.answer) return
        wrong++
        if ([...o].every((ch) => kou.has(ch))) homophone++
      })
    }
    expect(wrong).toBeGreaterThan(30)
    expect(homophone / wrong).toBeGreaterThan(0.6)
""", """    const opts = writingCandidates(v, writingPoolOf(vocabBy.n4), kanji)
    expect(opts).toHaveLength(5)
    expect(opts.filter((o) => [...o].every((ch) => kou.has(ch))).length / opts.length).toBeGreaterThanOrEqual(0.6)
"""),
     ("contextQuestion(v, pool, mulberry32(seed))", "contextQuestion(v, mulberry32(seed))"))
print('ok')
