src = open('.judge/tests1.py', encoding='utf-8').read().split('# ---------- checkpoint ----------')[0]
exec(src)
edit('src/lib/conjDrill.ts',
 ("  return out.filter((w): w is Written => !!w)\n}\n\n/** 来る is written",
  "  return out.filter((w): w is Written => !!w && !isSaid(c, form, w))\n}\n\n/** 来る is written"),
 ("/** Mistakes learners actually make: the wrong group's rule,",
  """/**
 * A "mistake" that people do say or write, so a learner could defend it: never offered as a wrong choice.
 * 食べらせる and 食べらされる, くれろ, なさります and なされ, 問って, and きれい without だ.
 */
function isSaid(c: Conjugable, form: ConjForm, w: Written): boolean {
  if (c.group === 2 && (form === 'causative' || form === 'causativePassive')) return /ら(せる|される)$/.test(w.reading)
  if (c.group === 2 && form === 'imperative') return c.reading.endsWith('くれる') && w.reading.endsWith('くれろ')
  if (c.group === 1 && /(いらっしゃ|なさ|くださ|おっしゃ|ござ)る$/.test(c.reading)) return (form === 'masu' && w.reading.endsWith('ります')) || (form === 'imperative' && w.reading.endsWith('れ'))
  if (c.group === 1 && /[問請]う$/.test(c.word)) return /っ(て|た|たら)$/.test(w.reading)
  return (c.group === 'na' || c.group === 'noun') && form === 'present' && w.word === c.word
}

/** Mistakes learners actually make: the wrong group's rule,"""))
edit('src/lib/conjugate.ts',
 ("export const UNUSED_FORMS: Readonly<Record<string, readonly VerbForm[]>> = {\n","export const UNUSED_FORMS: Readonly<Record<string, readonly VerbForm[]>> = {\n  ある: ['imperative'],\n"))
