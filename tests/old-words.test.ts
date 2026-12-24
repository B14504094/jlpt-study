/**
 * Words people no longer say (背広, 看護婦 …) are on an optional list per level: they keep their ids and a learner's cards,
 * but no lesson, review, list or question uses them. Words of the lists stay where they were.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { oldWordProblems } from '../scripts/lib/checks.ts'
import { readPinned } from '../scripts/lib/manifest.ts'
import { readOldWords } from '../scripts/lib/oldWords.ts'
import { LEVELS, ManifestSchema, type OldWord, type VocabItem } from '../src/data/schema.ts'
import { searchDocs } from '../src/lib/search.ts'
import { dueIds, asked, newCard, review } from '../src/lib/srs.ts'
import { listRows } from '../src/lib/wordList.ts'

const text = (path: string) => readFileSync(fileURLToPath(new URL(`../src/data/${path}`, import.meta.url)), 'utf8')
const read = <T>(path: string) => JSON.parse(text(path)) as T
const manifest = ManifestSchema.parse(read('manifest.json'))
const levels = LEVELS.map((level) => {
  const code = level.toLowerCase()
  return { level, code, vocab: read<VocabItem[]>(`vocab/${code}.json`), old: read<OldWord[]>(`old/${code}.json`) }
})
const listed = readOldWords()

describe('words people no longer say', () => {
  it('are on the list of their level, with what people say now and a note', () => {
    expect(levels.flatMap((l) => l.old.map((v) => v.id)).sort()).toEqual(Object.keys(listed).sort())
    for (const l of levels) {
      expect(manifest.levels.find((m) => m.level === l.level)!.oldWords, l.level).toEqual(l.old.map((v) => v.id))
      expect(oldWordProblems(l.old, listed, l.level, new Map(l.vocab.map((v) => [v.id, v]))), l.level).toEqual([])
    }
    const nurse = levels.flatMap((l) => l.old).find((v) => v.word === '看護婦')!
    expect(nurse.now).toEqual(['{看護師|かんごし}'])
  })

  it('give their place only to a new word, so that no other word changes its lesson', () => {
    const pinned = new Set(Object.values(readPinned()).flatMap((ls) => (ls ?? []).flatMap((l) => l.ids)))
    for (const l of levels) {
      const by = Object.entries(listed).flatMap(([id, o]) => (o.by && id.startsWith(l.code) ? [o.by] : []))
      const last = l.vocab.map((v) => v.id).filter((id) => !pinned.has(id) && !by.includes(id)).sort().at(-1)!
      expect(by.filter((id) => id <= last), `${l.level}: words up to ${last} have a lesson of their own`).toEqual([])
    }
  })

  it('are in no lesson, and no question shows them', () => {
    for (const l of levels) {
      const ids = new Set(l.vocab.map((v) => v.id))
      for (const v of l.old) expect(ids.has(v.id), v.word).toBe(false)
    }
    // The judged options, the kanji pages and the checkpoints name words by id.
    const uses = LEVELS.flatMap((l) => [`checked/${l.toLowerCase()}.json`, `kanji/${l.toLowerCase()}.json`, `checkpoint/${l.toLowerCase()}.json`]).map(text)
    for (const id of Object.keys(listed)) for (const t of uses) expect(t.includes(`"${id}"`), id).toBe(false)
  })

  it('a word that took the place of an old one is in its lesson', () => {
    const nurse = levels[1].vocab.find((v) => v.word === '看護師')!
    expect(nurse.lesson).toBeLessThan(34)
  })

  it('stay in the search index, and are in no word list', () => {
    const { vocab, old } = levels[1]
    const docs = searchDocs({ vocab: [...vocab, ...old] })
    const nurse = docs.find((d) => d.text === '看護婦')
    expect(nurse?.lesson).toBe(0)
    expect(listRows('vocab', docs).map((r) => r.head)).not.toContain('看護婦')
    expect(listRows('vocab', docs).length).toBe(vocab.length)
  })

  it('keep the learner\u2019s card, which is never due again', () => {
    const [old] = levels[1].old
    const taught = levels[1].vocab[0]
    const card = review(newCard(0), 4, 0)
    const cards = { [old.id]: card, [taught.id]: card, [`${old.id}#te`]: card }
    const gone = new Set(manifest.levels.flatMap((l) => l.oldWords))
    expect(dueIds(cards, 1000, gone)).toEqual([taught.id])
    expect(asked([old.id, taught.id], gone)).toEqual([taught.id])
  })

  it('validate reports a word that is missing from its list, still taught, or without a replacement', () => {
    const l = levels[1]
    const taught = new Map(l.vocab.map((v) => [v.id, v]))
    expect(oldWordProblems([], listed, 'N4', taught)[0]).toContain('not on the list')
    expect(oldWordProblems(l.old, listed, 'N4', new Map<string, unknown>([...taught, [l.old[0].id, l.old[0]]])).join()).toContain('also in a lesson')
    const by = l.old.find((v) => listed[v.id].by)!
    expect(oldWordProblems(l.old, listed, 'N4', new Map([...taught].filter(([id]) => id !== listed[by.id].by))).join()).toContain('is in no lesson')
  })
})
