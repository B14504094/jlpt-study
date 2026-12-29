import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { lessonData } from '../scripts/vite-lesson-data.ts'
import type { GrammarPoint, Kanji, Level, VocabItem } from '../src/data/schema.ts'
import { conjugateAll } from '../src/lib/conjugate.ts'
import { findForm } from '../src/lib/findForm.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { meaningText } from '../src/lib/meaning.ts'
import { prepareIndex, search, type SearchDoc } from '../src/lib/search.ts'
import { NO_FILTER, filterRows, listRows, sortRows, type ListFilter, type ListKind } from '../src/lib/wordList.ts'
import { dataFile } from './helpers.ts'

// The Search page loads a compact index per level (five files, about 0.7 MB gzipped), not every lesson of every
// level (738 files, 15 MB): what a search matches on, and the full items only for the results shown. The word,
// kanji and grammar lists are made from the same files, so the index also holds the columns they show.

const plugin = lessonData(fileURLToPath(new URL('..', import.meta.url)))
const LEVELS: Level[] = ['N5', 'N4', 'N3', 'N2', 'N1']

/** The module the plugin serves for a level's index, and the entries in it. */
function indexFile(level: Level): { code: string; docs: SearchDoc[] } {
  const load = plugin.load as (this: unknown, id: string) => string
  const code = load.call({ addWatchFile() {} }, `\0virtual:lesson-data/search/${level.toLowerCase()}`)
  const json = JSON.parse(code.slice('export default JSON.parse('.length, code.lastIndexOf(')'))) as string
  return { code, docs: (JSON.parse(json) as Omit<SearchDoc, 'level'>[]).map((d) => ({ ...d, level })) }
}

const files = new Map(LEVELS.map((l) => [l, indexFile(l)]))
const index = prepareIndex([...files.values()].flatMap((f) => f.docs))
const ids = (docs: SearchDoc[]) => docs.map((d) => d.id)
const texts = (docs: SearchDoc[]) => docs.map((d) => d.text)

describe('the search index files', () => {
  it('hold only what a search matches on and what the lists show', () => {
    const common = ['id', 'type', 'level', 'lesson', 'text', 'romaji', 'en', 'zh']
    const allowed = {
      vocab: new Set([...common, 'alt', 'reading', 'pos', 'verbGroup', 'adjType', 'tags']),
      kanji: new Set([...common, 'on', 'kun', 'tw', 'strokes', 'tags']),
      grammar: new Set([...common, 'formation']),
      topic: new Set([...common, 'reading']),
    }
    for (const [level, f] of files) {
      expect(f.docs.length, level).toBeGreaterThan(100)
      for (const d of f.docs) for (const key of Object.keys(d)) expect(allowed[d.type].has(key), `${d.id}.${key}`).toBe(true)
      expect(new Set(f.docs.map((d) => d.type)), level).toEqual(new Set(['vocab', 'grammar', 'kanji', 'topic']))
    }
  })

  it('are under 1 MB gzipped for every level together', () => {
    const sizes = LEVELS.map((l) => gzipSync(files.get(l)!.code).length)
    expect(sizes.reduce((a, b) => a + b, 0)).toBeLessThan(1_000_000)
  })

  it('of one level are under 300 kB gzipped (a list of one level loads nothing else)', () => {
    for (const l of LEVELS) expect(gzipSync(files.get(l)!.code).length, l).toBeLessThan(300_000)
  })

  it('give every word, grammar point and kanji its lesson (to load the full item)', () => {
    for (const f of files.values()) for (const d of f.docs) if (d.type !== 'topic') expect(Number.isInteger(d.lesson), d.id).toBe(true)
  })
})

describe('search over every level', () => {
  it('finds a word by kanji, kana, katakana, romaji, English, "to …" and Chinese', () => {
    for (const q of ['食べる', 'たべる', 'タベル', 'taberu', 'eat', 'to eat', '吃']) expect(texts(search(index, q).vocab), q).toContain('食べる')
  })

  it('finds a word by either romaji of a particle は', () => {
    for (const q of ['konnichiwa', 'konnichiha']) expect(search(index, q).vocab.map((d) => d.reading?.[0]), q).toContain('こんにちは')
  })

  it('finds grammar by pattern and meaning', () => {
    expect(texts(search(index, 'てください').grammar)[0]).toContain('てください')
    expect(search(index, 'please').grammar.length).toBeGreaterThan(0)
  })

  it('finds a kanji by itself, its readings (kana or romaji) and its meanings', () => {
    const kanji = (q: string) => texts(search(index, q).kanji)
    expect(kanji('食')[0]).toBe('食')
    for (const q of ['しょく', 'ショク', 'shoku', 'たべる', 'eat', '吃']) expect(kanji(q), q).toContain('食')
    // A kun reading is matched without its okurigana dot (た.べる).
    expect(search(index, 'た.べる').kanji).toEqual([])
  })

  it('finds a topic page by its name in English, Chinese or Japanese, and its sections by their titles', () => {
    for (const q of ['particles', '助詞', 'じょし', 'joshi']) expect(ids(search(index, q).topics), q).toContain('topic:particles')
    expect(ids(search(index, 'the topic').topics)).toContain('topic:particles#wa-topic')
    // The topic page is listed once, at its first level.
    expect(search(index, 'particles').topics.filter((d) => d.id === 'topic:particles').map((d) => d.level)).toEqual(['N5'])
  })

  it('searches every level', () => {
    for (const level of LEVELS) expect(search(index, files.get(level)!.docs.find((d) => d.type === 'vocab')!.text).vocab.some((d) => d.level === level), level).toBe(true)
  })

  describe('puts the best match first', () => {
    /** The first section, and its first entry as `word level`. */
    const first = (q: string) => {
      const r = search(index, q)
      const d = r[r.order[0]][0]
      return `${r.order[0]} ${d.text} ${d.level}`
    }

    it.each([
      ['吃', 'vocab 食べる N5'],
      ['學校', 'vocab 学校 N5'],
      ['water', 'vocab 水 N5'],
      ['水', 'vocab 水 N5'],
      ['きのう', 'vocab 昨日 N5'],
      ['kinou', 'vocab 昨日 N5'],
      ['go', 'vocab 行く N5'],
      ['to go', 'vocab 行く N5'],
      ['人', 'vocab 人 N5'],
      ['先生', 'vocab 先生 N5'],
      ['すし', 'vocab すし N5'],
      ['因為', 'grammar 〜から（理由） N5'],
      ['because', 'grammar 〜から（理由） N5'],
    ])('%s: %s', (q, expected) => expect(first(q)).toBe(expected))

    it('gives から and ので before the harder ways to say 因為', () => {
      expect(texts(search(index, '因為').grammar).slice(0, 2)).toEqual(['〜から（理由）', '〜ので'])
    })

    it('matches as good as each other: the easier level first, and old words last', () => {
      const words = files.get('N5')!.docs.concat(...LEVELS.slice(1).map((l) => files.get(l)!.docs)).filter((d) => d.type === 'vocab')
      const level = (d: SearchDoc) => (d.lesson === 0 ? 5 : LEVELS.indexOf(d.level))
      // Every reading that words of two levels have.
      const byReading = Map.groupBy(words, (d) => d.reading?.[0] ?? d.text)
      let checked = 0
      for (const [reading, same] of byReading) {
        // (Every fifth of them: a search looks at every word.)
        if (new Set(same.map(level)).size < 2 || checked++ % 5) continue
        const found = search(index, reading).vocab.filter((d) => d.reading?.[0] === reading && !d.text.includes('〜') && d.text !== reading)
        expect(found.map(level), reading).toEqual(found.map(level).sort((a, b) => a - b))
      }
      expect(checked).toBeGreaterThan(300)
    })

    it('gives a word itself before everything else, for every fourth N5 word', () => {
      for (const d of files.get('N5')!.docs.filter((_, i) => i % 4 === 0)) {
        if (d.type !== 'vocab') continue
        const r = search(index, d.text)
        expect(r.vocab[0].text.replace(/〜/g, ''), d.text).toBe(d.text.replace(/〜/g, ''))
        expect(r.forms.has(r.vocab[0].id), d.text).toBe(false)
      }
    })
  })

  describe('finds a word by its forms', () => {
    const form = (q: string) => {
      const r = search(index, q)
      const f = r.forms.get(r.vocab[0]?.id)
      return f && `${f.typed} ${f.word} ${f.as.map((x) => `${x.ja} ${x.name}`).join(', ')}`
    }
    it.each([
      ['たべます', 'たべます 食べる ます形 conj.form.masu'],
      ['食べました', '食べました 食べる ます形 conj.ending.mashita'],
      ['食べました。', '食べました 食べる ます形 conj.ending.mashita'],
      ['行って', '行って 行く て形 conj.form.te'],
      ['たかくない', 'たかくない 高い 否定形 conj.form.negative'],
      ['tabemashita', 'たべました 食べる ます形 conj.ending.mashita'],
      ['takakunai', 'たかくない 高い 否定形 conj.form.negative'],
      ['ikimashou', 'いきましょう 行く ます形 conj.ending.mashou'],
      ['食べられる', '食べられる 食べる 可能形 conj.form.potential, 受身形 conj.form.passive'],
      ['食べている', '食べている 食べる 〜ている search.form.teiru'],
      ['飲みたい', '飲みたい 飲む 〜たい search.form.tai'],
      ['静かな', '静かな 静か 〜な search.form.na'],
      ['勉強しました', '勉強しました 勉強する ます形 conj.ending.mashita'],
      ['来なかった', '来なかった 来る なかった形 conj.form.nakatta'],
      ['よくない', 'よくない いい 否定形 conj.form.negative'],
    ])('%s: %s', (q, expected) => expect(form(q)).toBe(expected))

    it('every form in the tables of every verb and adjective is known as a form of it', () => {
      let forms = 0
      const missed: string[] = []
      for (const [level, { docs }] of files) {
        for (const d of docs) {
          if (d.type !== 'vocab' || !(d.verbGroup || d.adjType) || d.text.includes('〜')) continue
          const word = { word: d.text, reading: d.reading?.[0] ?? d.text, verbGroup: d.verbGroup, adjType: d.adjType }
          const all = conjugateAll(word.word, word.reading, d.verbGroup ?? d.adjType!)
          forms += all.length
          for (const { form, result } of all) {
            if (result.word === d.text) continue
            const [written, kana] = [findForm(word, result.word, ''), findForm(word, result.reading, result.reading)]
            for (const f of [written, kana]) if (!f || (form !== 'dict' && !f.as.some((x) => x.name === `conj.form.${form}`))) missed.push(`${level} ${d.text} ${result.word}`)
          }
        }
      }
      expect(missed).toEqual([])
      expect(forms).toBeGreaterThan(20_000)
    })

    it('finds 勉強 by 勉強する, which needs no explanation', () => {
      const r = search(index, '勉強する')
      expect(texts(r.vocab)[0]).toBe('勉強')
      expect(r.forms.get(r.vocab[0].id)?.as).toEqual([])
    })

    it('does not take a word or a single kana for a form', () => {
      for (const q of ['見せる', 'い', 'に', 'eat', '食べる']) expect(search(index, q).forms.size, q).toBe(0)
    })
  })

  it('answers within a fraction of a second', () => {
    const start = performance.now()
    for (const q of ['taberu', 'eat', '食', 'の', 'to go', 'particles', 'たべる', 'a']) search(index, q)
    // Eight searches over every level; on a phone the page answers well within a second.
    expect(performance.now() - start).toBeLessThan(2000)
  })
})

describe('the lists made from the index files', () => {
  const docs = [...files.values()].flatMap((f) => f.docs)
  const rows = { vocab: listRows('vocab', docs), kanji: listRows('kanji', docs), grammar: listRows('grammar', docs) }
  const items = <T>(get: (lv: string) => T[]) => LEVELS.flatMap((l) => get(l.toLowerCase()))
  const vocab = items((lv) => dataFile<VocabItem[]>(`vocab/${lv}.json`))
  const kanji = items((lv) => dataFile<{ kanji: Kanji[] }>(`kanji/${lv}.json`).kanji)
  const grammar = items((lv) => dataFile<{ points: GrammarPoint[] }>(`grammar/${lv}.json`).points)
  const none = { cards: {}, mistakes: {} }
  const find = (kind: ListKind, f: Partial<ListFilter>) => filterRows(rows[kind], { ...NO_FILTER, ...f }, none).map((r) => r.head)

  it('show every word as the lesson files have it', () => {
    expect(rows.vocab.map((r) => [r.id, r.level, r.lesson, r.head, r.reading, r.meaning, r.pos, r.verbGroup, r.adjType])).toEqual(
      vocab.map((v) => [v.id, v.level, v.lesson, v.word, v.reading, meaningText(v), v.pos, v.verbGroup, v.adjType]),
    )
  })

  it('show every kanji as the lesson files have it', () => {
    expect(rows.kanji.map((r) => [r.id, r.level, r.lesson, r.head, r.on, r.kun, r.meaning, r.strokes])).toEqual(
      kanji.map((k) => [k.id, k.level, k.lesson, k.char, k.on.join('、'), k.kun.join('、'), { en: k.meanings.en.join(', '), zhHant: k.meanings.zhHant.join('、') }, k.strokes]),
    )
  })

  it('show every grammar point as the lesson files have it', () => {
    expect(rows.grammar.map((r) => [r.id, r.level, r.lesson, r.head, r.formation, r.meaning])).toEqual(
      grammar.map((g) => [g.id, g.level, g.lesson, stripFurigana(g.pattern), stripFurigana(g.formation), g.meaning]),
    )
  })

  it('are searched by word, other spelling, reading, romaji as spelled or said, and both meanings', () => {
    for (const query of ['食べる', 'たべる', 'タベル', 'taberu', 'to eat', '吃']) expect(find('vocab', { query }), query).toContain('食べる')
    for (const query of ['konnichiwa', 'konnichiha']) expect(filterRows(rows.vocab, { ...NO_FILTER, query }, none).map((r) => r.reading), query).toContain('こんにちは')
    const other = vocab.find((v) => v.alt?.length)!
    expect(find('vocab', { query: other.alt![0] })).toContain(other.word)
    // A kanji also by its Taiwan form: 気 by 氣.
    for (const query of ['気', '氣', 'き', 'キ', 'ki']) expect(find('kanji', { query }), query).toContain('気')
    for (const query of ['しょく', 'shoku', 'たべる', 'eat', '吃']) expect(find('kanji', { query }), query).toContain('食')
    for (const query of ['てください', 'please']) expect(find('grammar', { query }).some((h) => h.includes('ください')), query).toBe(true)
    const form = grammar.find((g) => g.id === 'n5-g-001')!
    expect(find('grammar', { query: stripFurigana(form.formation) })).toContain(stripFurigana(form.pattern))
  })

  it('are filtered by part of speech and sorted by reading in every kind', () => {
    expect(find('vocab', { pos: 'verb' })).toContain('食べる')
    expect(find('vocab', { pos: 'noun' })).not.toContain('食べる')
    const collator = new Intl.Collator('ja')
    for (const kind of ['vocab', 'kanji', 'grammar'] as const) {
      const keys = sortRows(rows[kind], 'reading').map((r) => r.sortKey)
      expect(keys.every((k) => k.length > 0), kind).toBe(true)
      expect(keys.every((k, i) => i === 0 || collator.compare(keys[i - 1], k) <= 0), kind).toBe(true)
    }
  })
})
