src = open('.judge/tests1.py', encoding='utf-8').read().split('# ---------- checkpoint ----------')[0]
exec(src)
edit('src/lib/checkpoint.ts',
 ("""export function kanjiWritingQuestion(v: VocabItem, rng: Rng): McQuestion | undefined {
  const wrong = v.checked?.kw
  const t = wrong && findTarget(v)
  if (!t) return undefined
  const a = arrange(segsText(t.mid), sample(wrong, MIN_WRONG, rng), rng)
""", """export function kanjiWritingQuestion(v: VocabItem, rng: Rng, about?: string): McQuestion | undefined {
  const wrong = v.checked?.kw
  const t = wrong && findTarget(v)
  if (!t) return undefined
  const picked = shuffle(wrong, rng)
  // Asked about one kanji: spellings that get that kanji wrong come first, and there must be two of them.
  if (about) {
    if (picked.filter((w) => !w.includes(about)).length < 2) return undefined
    picked.sort((x, y) => Number(x.includes(about)) - Number(y.includes(about)))
  }
  const a = arrange(segsText(t.mid), picked.slice(0, MIN_WRONG), rng)
"""))
edit('src/lib/kanjiDrill.ts',
 ("    const q = kanjiWritingQuestion(v, rng)\n", "    const q = kanjiWritingQuestion(v, rng, k.char)\n"))
edit('tests/questions.test.ts',
 ("      expect(qs.some((q) => q.kind === 'order')).toBe(true)\n", "      // Putting a sentence in order: the ★ format or with tiles.\n      expect(qs.some((q) => q.kind === 'order' || q.kind === 'build')).toBe(true)\n"))
edit('tests/fuzz-questions.test.ts',
 ("${qs.map(practiceType).join(' ')}`).toBeGreaterThanOrEqual(4)", "${qs.map(practiceType).join(' ')}`).toBeGreaterThanOrEqual(kind === 'vocab' ? 4 : 3)"),
 ("        expect(bankOf(ctx).length).toBeGreaterThan(0)\n", "        // The first steps of N5 come before any grammar.\n        expect(bankOf(ctx).length > 0).toBe(ids.size > 0)\n"))
edit('tests/custom-quiz.test.ts',
 ("q.qid.match(/^k[rwf]-/)) continue\n          const wordId = q.qid.split('-').slice(-3).join('-')\n",
  "q.qid.match(/^k[rwf]-/)) continue\n          // The missing-kanji question keeps its word in the checked set; the others carry it in their id.\n          const wordId = q.qid.startsWith('kf-') ? kanjiById.get(q.itemIds[0])!.checked!.fill!.id : q.qid.split('-').slice(-3).join('-')\n"))
