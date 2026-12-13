"""The fuzzer: new signatures, and the invariant that every question is one two judges passed."""
src = open('.judge/tests1.py', encoding='utf-8').read().split('# ---------- checkpoint ----------')[0]
exec(src)
F = 'tests/fuzz-questions.test.ts'
edit(F,
     (" * use, exactly one right answer (or every right answer accepted), and the mixing rules.\n",
      " * use, exactly one right answer (or every right answer accepted), and the mixing rules. Every question must also\n * be one that two judges passed, with no option outside its checked set (tests/judged.ts).\n"),
     ("  closeMeaning,\n", ""), ("  oddReason,\n", ""),
     ("import { mulberry32 } from '../src/lib/rng.ts'\n", "import { mulberry32 } from '../src/lib/rng.ts'\nimport { closeMeaning } from '../src/lib/meaning.ts'\n"),
     ("import { levelFiles } from './helpers.ts'\n", "import { levelFiles } from './helpers.ts'\nimport { judgedProblem } from './judged.ts'\n"),
     ("const SEEDS = 6\n", "const SEEDS = 6\nconst bankOf = (ctx: StepCtx) => taughtPoints(ctx).flatMap(pointSentences)\n\n/** The invariant of every generator: the question carries the two judges' pass, with the options they passed. */\nconst judged = (q: Question) => expect(judgedProblem(q)).toBeUndefined()\n"),
     ("""      const words = m.options.map((o) => byWord.get(plain(o))!)
      for (const w of words) expect(w, `odd option ${words.map((x) => x?.word)} taught at ${ctx.level} ${ctx.pos}`).toBeDefined()
      expect(new Set(words.map((w) => w.word)).size).toBe(4)
      // One reason sets the answer apart, and no trait sets another word apart.
      expect(oddReason(words, m.answer)).toBeDefined()
      for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) expect(sharesMeaning(words[i], words[j])).toBe(false)
""", """      const words = m.options.map((o) => byWord.get(plain(o))!)
      for (const w of words) expect(w, `odd option ${words.map((x) => x?.word)} taught at ${ctx.level} ${ctx.pos}`).toBeDefined()
      expect(new Set(words.map((w) => w.word)).size).toBe(4)
      // The category is named, the three others are in it and the answer is not.
      expect(m.ask?.zhHant).toBeTruthy()
      const tag = item.checked!.odd!.tag
      words.forEach((w, i) => expect(w.tags.includes(tag), `${w.word} ${tag}`).toBe(i !== m.answer))
"""),
     ("genEnv(ctx).bank.some((b) =>", "bankOf(ctx).some((b) =>"),
     ("new Set(genEnv(ctx).bank.map((b) =>", "new Set(bankOf(ctx).map((b) =>"),
     ("vocabQuestionOf(k, item, env.words, env, rng)", "vocabQuestionOf(k, item, rng)"),
     ("        const env = genEnv(ctx)\n        for (let seed = 1; seed <= (l", "        for (let seed = 1; seed <= (l"),
     ("grammarQuestionOf(k, p, d.grammar, env, rng)", "grammarQuestionOf(k, p, env, rng)"),
     ("              checkVocabQuestion(k, q, item, ctx)\n", "              checkVocabQuestion(k, q, item, ctx)\n              judged(q)\n"),
     ("              checkGrammarQuestion(k, q, ctx)\n", "              checkGrammarQuestion(k, q, ctx)\n              judged(q)\n"),
     (re.compile(r"(buildVocabPractice\(d\.vocab\.filter\(\(v\) => v\.lesson === lesson\)), d\.vocab, "), r"\1, ", 4),
     (re.compile(r"(buildGrammarPractice\(d\.grammar\.filter\(\(p\) => p\.lesson === lesson\)), d\.grammar, "), r"\1, ", 3),
     ("          expect(qs.length).toBeGreaterThanOrEqual(10)\n          expect(qs.length).toBeLessThanOrEqual(15)\n", "          qs.forEach(judged)\n          expect(qs.length).toBeGreaterThanOrEqual(10)\n          expect(qs.length).toBeLessThanOrEqual(15)\n"),
     ("{ vocab, grammar, vocabPool: () => d.vocab }", "{ vocab, grammar }"),
     ("      expect(qs.length).toBe(15)\n", "      qs.forEach(judged)\n      expect(qs.length).toBe(15)\n"),
     ("""        for (const s of genEnv(ctx).bank) expect(ids.has(s.pointId)).toBe(true)
        expect(genEnv(ctx).bank.length).toBe(taughtPoints(ctx).flatMap(pointSentences).length)
""", """        expect(bankOf(ctx).length).toBeGreaterThan(0)
        for (const s of bankOf(ctx)) expect(ids.has(s.pointId)).toBe(true)
"""))
print('ok')
