src = open('.judge/tests1.py', encoding='utf-8').read().split('# ---------- checkpoint ----------')[0]
exec(src)
P='src/lib/practiceGen.ts'
span(P, "  let best: Conjugable | undefined\n  for (const v of words) {\n    const c = drillable(v)\n", "const hasKanjiText = ",
"""  let best: { c: Conjugable; length: number } | undefined
  for (const v of words) {
    const c = drillable(v)
    if (!c) continue
    // Written with the answer's own kanji; a word in kana (わかる) only when the dictionary also writes it so (分かる).
    const spellings = [c.word, ...(v.alt ?? [])]
    if (hasKanjiText(plain[0]) ? !spellings.some((s) => s[0] === plain[0]) : hasKanjiText(c.word[0])) continue
    // The form found in the answer may be followed by more (行く + のに), so the longest one tells the word:
    // しまった is しまう, not し of する.
    const length = Math.max(0, ...stemsOf(v, c).filter((f) => reading.startsWith(f) && (f.length > 1 || AFTER_STEM.test(reading.slice(1)))).map((f) => f.length))
    if (length && (!best || length > best.length || (length === best.length && c.reading.length < best.c.reading.length))) best = { c, length }
  }
  return best && wordFurigana(best.c.word, best.c.reading)
}

/** What can follow the one-kana stem of する or 来る (しながら, しかねます), so that しまう is not read as し + まう. */
const AFTER_STEM = /^(?:かね|ながら|つつ|すぎ|そう|た[いくかが]|やす|にく|はじめ|つづけ|おわ|なおし|がち|しだい|える|うる)/

""")
span(P, "/** The readings of every form of a word, and each without", "/** A lesson word left out of a sentence",
"""/**
 * The readings of every form of a word, and the ones more can be added to: 食べ, 食べられ, 食べなく, 高 (高すぎる).
 * Worked out once per word.
 */
function stemsOf(v: VocabItem, c: Conjugable): string[] {
  let s = stemCache.get(v)
  if (!s) {
    const of = (f: ConjForm) => {
      const r = conjugate(c.word, c.reading, c.group, f)
      return r ? [r, ...r.alt].map((x) => normalizeKana(x.reading)) : []
    }
    const cut = (f: ConjForm, n: number) => of(f).map((x) => x.slice(0, -n))
    s = [normalizeKana(c.reading), ...ALL_FORMS.flatMap(of)]
    if (isVerbGroup(c.group)) s.push(...cut('masu', 2), ...cut('nai', 1), ...cut('potential', 1), ...cut('passive', 1), ...cut('causative', 1), ...cut('causativePassive', 1))
    else s.push(...cut('negative', 1))
    if (c.group === 'i') s.push(normalizeKana(c.reading).slice(0, -1))
    s = [...new Set(s.filter(Boolean))]
    stemCache.set(v, s)
  }
  return s
}

""")
