import sys
sys.path.insert(0,r'C:\Users\jacky\AppData\Local\Temp\claude\s\776848012360\scratchpad\py')
from edit import edit
c='scripts/judge/candidates.ts'
edit(c,[
("const otherTopic = (a: VocabItem, b: VocabItem) => !a.tags.some((t) => b.tags.includes(t))\n",
"""const otherTopic = (a: VocabItem, b: VocabItem) => !a.tags.some((t) => b.tags.includes(t))
/** Of the item's level, or the one before it: an easier word gives itself away as wrong. */
const near = (a: { level: Level }, b: { level: Level }) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) <= 1
"""),
("return pickWords([same.filter((c) => otherTopic(item, c)), far.filter((c) => otherTopic(item, c)), far,",
 "return pickWords([same.filter((c) => near(item, c) && otherTopic(item, c)), same.filter((c) => otherTopic(item, c)), far.filter((c) => otherTopic(item, c)), far,"),
("""  const same = far.filter((c) => fineClass(c.pos) === cls)
""","""  // A noun that takes する (自立する) goes with nouns that do, a verb with an object with verbs that take one.
  const kind = (v: VocabItem) => `${v.verbGroup === 3}${v.pos.includes('vt')}`
  const same = far.filter((c) => fineClass(c.pos) === cls)
  const twin = same.filter((c) => kind(c) === kind(item) && near(item, c))
"""),
("return pickWords([same.filter((c) => otherTopic(item, c)), same, group","return pickWords([twin.filter((c) => otherTopic(item, c)), twin, same.filter((c) => otherTopic(item, c)), same, group"),
("const wrong = pickWords([far.filter((v) => otherTopic(item, v) && otherTopic(answer, v)), far], 6, rng)",
 "const wrong = pickWords([far.filter((v) => near(item, v) && otherTopic(item, v) && otherTopic(answer, v)), far.filter((v) => otherTopic(item, v) && otherTopic(answer, v)), far], 6, rng)"),
("""  for (const o of shuffle(pool, rng)) {
    if (out.length >= 5) break""","""  const mixed = shuffle(pool, rng)
  for (const o of [...mixed.filter((x) => near(k, x)), ...mixed]) {
    if (out.length >= 5) break"""),
])
s='scripts/judge/sets.ts'
edit(s,[
("${opts(m.map((x) => `${x.word} ${gloss(x, 1)}`))}`","${opts(m.map((x) => `${x.word} ${x.meanings.en[0]}`))}`"),
("""        if (kr.length >= 3) push('kr', v, v.example.ja, C.targetReading(v)!, kr, `${marked} ✔ ${C.targetReading(v)} ✘ ${opts(kr)}`)
""",""),
("""        if (kw.length >= 3) push('kw', v, v.example.ja, v.example.target, kw, `${marked}(${C.targetReading(v)}) ✘ ${opts(kw)}`)
""","""        if (kr.length >= 3 || kw.length >= 3)
          push('kanjiword', v, v.example.ja, `${v.example.target}|${C.targetReading(v)}`, [...kr, ...kw], `${marked} ✔ ${C.targetReading(v)} ✘ ${opts(kr)} ‖ ✘ ${kw.map((x, i) => `${'pqrst'[i]}) ${x}`).join('  ')}`, { kr, kw })
"""),
])
