src = open('.judge/tests1.py', encoding='utf-8').read().split('# ---------- checkpoint ----------')[0]
exec(src)
p='tests/conjDrill.test.ts'
s=open(p,encoding='utf-8',newline='').read(); nl='\r\n' if '\r\n' in s else '\n'
add='''
describe('only what cannot be argued about', () => {
  const every = LEVELS.flatMap((l) => levelFiles(l).vocab)
  const one = (word: string) => drillable(every.find((v) => v.word === word)!)
  const wrongs = (word: string, form: ConjForm) => conjWrongs(one(word)!, form).map((w) => w.word)

  it('never offers a form people really say as a wrong choice', () => {
    expect(wrongs('食べる', 'causative')).not.toContain('食べらせる')
    expect(wrongs('食べる', 'causativePassive')).not.toContain('食べらされる')
    expect(wrongs('くれる', 'imperative')).not.toContain('くれろ')
    expect(wrongs('なさる', 'masu')).not.toContain('なさります')
    expect(wrongs('いらっしゃる', 'imperative')).not.toContain('いらっしゃれ')
    expect(wrongs('問う', 'te')).not.toContain('問って')
    expect(wrongs('きれい', 'present')).not.toContain('きれい')
    for (const form of ['te', 'ta', 'tara'] as const) expect(wrongs('食べる', form).length).toBeGreaterThanOrEqual(3)
    expect(wrongs('食べる', 'causative').length).toBeGreaterThanOrEqual(3)
    expect(wrongs('きれい', 'present').length).toBeGreaterThanOrEqual(3)
    expect(drillAnswer(one('ある')!, 'imperative')).toBeUndefined()
  })

  it('asks nothing about nouns that are not used as verbs or adjectives, nor the group of a verb with two', () => {
    for (const w of ['原因', '科学', '冒険', '人柄', '在庫']) expect(one(w), w).toBeUndefined()
    for (const w of ['いる', '得る', '愛する', 'いらっしゃる', 'ふける']) {
      const v = every.find((x) => x.word === w)!
      const c = drillable(v)!
      expect(conjGroupQuestion(v, c), w).toBeUndefined()
      // Still conjugated.
      expect(drillAnswer(c, 'te'), w).toBeDefined()
    }
  })
})
'''
open(p,'w',encoding='utf-8',newline='').write(s.rstrip()+nl+add.replace('\n',nl))
