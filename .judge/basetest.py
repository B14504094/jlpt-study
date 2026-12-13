src = open('.judge/tests1.py', encoding='utf-8').read().split('# ---------- checkpoint ----------')[0]
exec(src)
edit('tests/practice-types.test.ts',
 ("  acceptedOrders,\n  buildQuestion,", "  acceptedOrders,\n  baseOfChoices,\n  buildQuestion,"),
 ("    expect(q.reading).toBe('よみます')\n  })\n})\n", """    expect(q.reading).toBe('よみます')
  })

  it('shows the word the answer is a form of, not one that begins alike (regression: かかる for 書かせました)', () => {
    const every = LEVELS.flatMap((l) => levelFiles(l).vocab)
    const base = (answer: string, others: string[]) => {
      const b = baseOfChoices(fill('（　）。', [answer, ...others], 0, 'form'), every)
      return b && stripFurigana(b)
    }
    expect(base('{書|か}かせました', ['{書|か}きました'])).toBe('書く')
    expect(base('{会|あ}って', ['{会|あ}った'])).toBe('会う')
    expect(base('{飲|の}んで', ['{飲|の}んだ'])).toBe('飲む')
    expect(base('{戻|もど}す', ['{戻|もど}し'])).toBe('戻す')
    expect(base('{起|お}こり{得|う}る', ['{起|お}こして'])).toBe('起こる')
    expect(base('{思|おも}いつつ', ['{思|おも}って'])).toBe('思う')
    expect(base('しまった', ['した'])).toBe('しまう')
    expect(base('しかねます', ['します'])).toBe('する')
    expect(base('{払|はら}わ', ['{払|はら}い'])).toBe('払う')
    // Not a form of any word.
    expect(base('どこから', ['どこまで'])).toBeUndefined()
  })
})
"""),
 ("import type { GrammarFill, GrammarPoint } from '../src/data/schema.ts'", "import { LEVELS, type GrammarFill, type GrammarPoint } from '../src/data/schema.ts'"))
