exec(open('.judge/edit10.py',encoding='utf-8').read().split("cutedit('src/lib/questions.ts',cuts=[")[0])
cutedit('scripts/judge/sets.ts',[
("    case 'kanji':\n      return kanji()\n","    case 'plain':\n      return plain()\n    case 'kanji':\n      return kanji()\n"),
("export function words(): Row[] {","""/**
 * Function words (ここ, 〜さん, それから …) whose wrong meanings were mostly greetings: clearly wrong, but too easy.
 * They get plain nouns, verbs and adjectives instead, words of a later N5 lesson in the first lessons.
 */
export function plain(): Row[] {
  const out: Row[] = []
  for (const l of LEVELS) {
    const d = files.get(l)!
    for (const v of d.vocab) {
      const taught = C.taughtWords(C.ctxFor(files, l, 'vocab', v.lesson))
      const easy = C.meaningCandidates(v, taught, C.rngOf('m' + v.id)).filter((x) => x.tags.includes('greetings') || x.pos.includes('int')).length
      if (easy < 2 || v.tags.includes('greetings')) continue
      const pool = [...new Set([...taught, ...files.get('N5')!.vocab.filter((x) => x.lesson <= 15)])]
      const w = C.plainCandidates(v, pool, C.rngOf('p' + v.id))
      out.push({ key: `m:${v.id}`, type: 'm', level: l, q: v.word, a: gloss(v, 9), w: w.map((x) => gloss(x, 9)), line: `${v.word}[${[v.reading, ...(v.readings ?? [])].join('/')}] ＝ ${gloss(v)} ✘ ${opts(w.map((x) => `${x.word} ${x.meanings.en[0]}`))}`, data: w.map((x) => x.id) })
    }
  }
  return out
}

export function words(): Row[] {"""),
])
cutedit('scripts/judge/candidates.ts',[("/** The example sentence of a word with the word left out, when","""/** 意味 for a function word: everyday nouns, verbs and adjectives, one or two of each. */
export function plainCandidates(item: VocabItem, words: readonly VocabItem[], rng: Rng): VocabItem[] {
  const far = words.filter((c) => clean(c) && farFrom(item, c) && otherTopic(item, c) && closedClasses(c).size === 0 && posGroup(c.pos) !== 'other')
  const of = (g: string) => shuffle(far.filter((c) => posGroup(c.pos) === g), rng)
  const groups = [...new Set(far.map((c) => posGroup(c.pos)))].map(of)
  const mixed = [0, 1, 2, 3, 4].flatMap((i) => groups.flatMap((g) => g.slice(i, i + 1)))
  const out: VocabItem[] = []
  for (const c of mixed) if (out.length < 5 && !out.some((o) => o.word === c.word || sharesMeaning(o, c))) out.push(c)
  return out
}

/** The example sentence of a word with the word left out, when""")])
