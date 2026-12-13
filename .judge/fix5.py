src = open('.judge/tests1.py', encoding='utf-8').read().split('# ---------- checkpoint ----------')[0]
exec(src)
edit('scripts/judge/stored.ts',
 ("(x.key.startsWith('odd') ? x.w.length < 3 : x.w.length < 2)", "x.w.length < fewest(x.key)"),
 ("/**\n * The rule of the question bank:", "/** The fewest wrong options a question may have: topic pages also ask \"着て or 切って?\", with two choices. */\nconst fewest = (key: string) => (key.startsWith('odd') ? 3 : key.startsWith('topic') ? 1 : 2)\n\n/**\n * The rule of the question bank:"))
edit('tests/questions.test.ts',
 ("        if (q.kind === 'mc') expect(new Set(q.options.map(txt)).size).toBe(4)\n        if (q.kind === 'match')", "        // \"Which of the two did you hear?\" has two choices.\n        if (q.kind === 'mc') expect(new Set(q.options.map(txt)).size).toBe(q.variant === 'minimalPair' ? 2 : 4)\n        if (q.kind === 'match')"))
edit('tests/regress-conj.test.ts',
 ("describe('C-018 meaning hint and no other-group options for kana-only verbs'", "describe('C-018 meaning hint, and no question on the group, for kana-only verbs'"),
 ("`${id}: hint on MC and group questions`", "`${id}: hint on the choices, group not asked`"),
 ("""      const g = conjGroupQuestion(v, c)
      expect(g?.hint?.en).toBe(v.meanings.en.join('; '))
      expect(g?.hint?.zhHant).toBe(v.meanings.zhHant.join('；'))
      const q = conjMcQuestion(v, c, 'masu', rng())
      expect(q?.hint?.en).toBe(v.meanings.en.join('; '))
""", """      // いる is 居る and 要る: in kana its group can be argued about, so it is not asked at all.
      expect(conjGroupQuestion(v, c)).toBeUndefined()
      const q = conjMcQuestion(v, c, 'masu', rng())
      expect(q?.hint?.en).toBe(v.meanings.en.join('; '))
      expect(q?.hint?.zhHant).toBe(v.meanings.zhHant.join('；'))
"""))
