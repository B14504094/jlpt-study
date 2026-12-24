/** More sentences for the words and points, and the short talks (content/extra, lib/extra.ts), in the practice of a lesson. */
import { describe, expect, it } from 'vitest'
import { DialogueSchema, ExtraFileSchema, ExtraSentenceSchema, LEVELS, type Dialogue, type ExtraFile, type ExtraSentence, type PathFile } from '../src/data/schema.ts'
import { askedSigs, memoryOf, withAsked, type AskedMap } from '../src/lib/asked.ts'
import { dialogueQuestions, extraChoice, extraDictation, extraQuestions, extraReading, extraTyped, reachedExtra, type LessonExtra } from '../src/lib/extra.ts'
import { mixOf, signature } from '../src/lib/practiceMix.ts'
import { buildGrammarPractice, buildVocabPractice, lessonDone, vocabCandidates } from '../src/lib/practiceSession.ts'
import { practiceType, switchesFor, typePrefs } from '../src/lib/practiceTypes.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import type { Card } from '../src/lib/srs.ts'
import type { McQuestion, Question } from '../src/lib/types.ts'
import { FormDetector, GrammarDetector, loadLevel, loadTopics, vocabWords, type FullTokenizer, type LevelData } from '../scripts/lib/taught.ts'
import { extraTexts, dialogueTexts, parseDialogues, parseSentences, sentenceProblems, dialogueProblems } from '../scripts/lib/extra.ts'
import { itemsOf, placeTexts } from '../scripts/lib/drills.ts'
import { loadTokenizer } from '../scripts/lib/particles.ts'
import { dataFile, n5 } from './helpers.ts'
import { judgedProblem } from './judged.ts'

const word = (w: string) => n5.vocab.find((v) => v.word === w)!
const medicine: ExtraSentence = ExtraSentenceSchema.parse({ id: 'n5-s-9001', item: word('薬').id, step: 'vocab:1', ja: '{朝|あさ}ごはんのあと、（　）を{飲|の}みます。', right: '{薬|くすり}', wrong: ['{切手|きって}', '{雑誌|ざっし}', '{時計|とけい}', '{傘|かさ}'], en: 'I take medicine after breakfast.', zhHant: '早餐後我吃藥。' })
const talk = (id: string, lesson: string): Dialogue =>
  DialogueSchema.parse({
    id,
    lesson,
    step: lesson,
    scene: { en: 'At a shop.', zhHant: '在店裡。' },
    lines: ['これをください。', 'はい、どうぞ。', 'いくらですか。', '{百円|ひゃくえん}です。'].map((ja, i) => ({ ja, en: `Line ${i + 1}.`, zhHant: `第${i + 1}句。` })),
    questions: ['one', 'two'].map((n) => ({ ask: { en: `Question ${n}?`, zhHant: `問題${n}？` }, right: { en: 'right', zhHant: '對' }, wrong: ['a', 'b', 'c'].map((x) => ({ en: `wrong ${x}`, zhHant: `錯${x}` })), why: { en: 'It says so.', zhHant: '對話裡這樣說。' } })),
  })
const rng = () => mulberry32(5)
const furi = (q: McQuestion) => q.options.map((o) => (o.t === 'ja' ? o.furi : ''))

describe('questions on one more sentence', () => {
  it('asks which word stands there, without showing the meaning first', () => {
    const q = extraChoice(medicine, rng())
    expect(q).toMatchObject({ kind: 'mc', variant: 'context', key: 'sent:n5-s-9001', itemIds: [word('薬').id], translation: { en: medicine.en, zhHant: medicine.zhHant } })
    expect(q.options).toHaveLength(4)
    expect(furi(q)[q.answer]).toBe('{薬|くすり}')
    expect(q.ask ?? q.hint).toBeUndefined()
    expect(practiceType(q)).toBe('context')
    // A pattern is asked as a grammar question.
    expect(practiceType(extraChoice({ ...medicine, item: 'n5-g-001' }, rng()))).toBe('fill')
  })

  it('has the word typed only as it is in the dictionary, and where nothing else fits', () => {
    const v = word('薬')
    expect(extraTyped(medicine, v)).toMatchObject({ kind: 'type', variant: 'cloze', reading: 'くすり', hint: { en: expect.stringContaining('medicine') as string } })
    expect(extraTyped({ ...medicine, typed: false }, v)).toBeUndefined()
    expect(extraTyped({ ...medicine, right: '{飲|の}みました' }, word('飲む'))).toBeUndefined()
  })

  it('asks its reading with the wrong readings that were judged, when it is read as in the lesson', () => {
    const v = n5.vocab.find((x) => x.checked?.kr && x.word === x.example.target && /^[一-鿿]+$/.test(x.word))!
    const s = { ...medicine, item: v.id, right: `{${v.word}|${v.reading}}` }
    const q = extraReading(s, v, rng())!
    expect(q).toMatchObject({ variant: 'kanjiRead', key: 'sent:n5-s-9001:read' })
    expect(q.options.filter((_, i) => i !== q.answer).every((o) => o.t === 'ja' && v.checked!.kr!.includes(o.furi))).toBe(true)
    expect(q.prompt).toMatchObject({ furi: expect.stringContaining(v.word) as string, mark: { mode: 'nofuri' } })
    expect(extraReading({ ...s, right: `{${v.word}|ちがう}` }, v, rng())).toBeUndefined()
  })

  it('has a short sentence written from hearing, not a long one', () => {
    expect(extraDictation({ ...medicine, ja: '（　）を{飲|の}みます。' })).toMatchObject({ variant: 'dictation', key: 'sent:n5-s-9001:heard' })
    expect(extraDictation({ ...medicine, ja: '{朝|あさ}ごはんのあとで、（　）をいつも{飲|の}んでいます。' })).toBeUndefined()
  })
})

describe('when a sentence can be asked', () => {
  const path = dataFile<PathFile>('path/n5.json')
  const card = { ef: 2.5, iv: 30, reps: 5, due: 99999, lapses: 0 } as Card
  const at = (n: number) => n5.vocab.filter((v) => v.lesson === n).map((v) => v.id)
  const taught = [1, 2, 3, 4, 5].flatMap(at)
  const extra: LessonExtra = { sentences: [{ ...medicine, id: 'n5-s-9001', step: 'vocab:2' }, { ...medicine, id: 'n5-s-9002', step: 'vocab:5' }], dialogues: [talk('n5-t-901', 'vocab:2')], later: { 'vocab:5': { ids: at(5), taught: taught.length } } }
  const ids = (cards: Record<string, Card>, step = 'vocab:2', skipped = {}) => reachedExtra(extra, path, step, { cards, skipped }).sentences.map((s) => s.id.slice(-1)).join('')

  it('at once when the lesson has taught all of it, later when it takes a later lesson', () => {
    expect(ids({})).toBe('1')
    expect(ids(Object.fromEntries(taught.map((id) => [id, card])))).toBe('12')
    // From that lesson itself on, whatever is learned.
    expect(ids({}, 'vocab:5')).toBe('12')
    // Not when only that one lesson was learned, or it was skipped with nothing before it known.
    expect(ids(Object.fromEntries(at(5).map((id) => [id, card])))).toBe('1')
    expect(ids(Object.fromEntries([1, 2, 3, 4].flatMap(at).map((id) => [id, card])), 'vocab:2', { 'N5:vocab:5': 1 })).toBe('12')
    expect(reachedExtra(extra, path, 'vocab:1', { cards: {} }).dialogues).toEqual([])
  })
})

describe('a talk in a round', () => {
  const words = n5.vocab.filter((v) => v.lesson === 6)
  const points = n5.grammar.filter((p) => p.lesson === 3)
  const extra: ExtraFile = { sentences: [], dialogues: [talk('n5-t-901', 'vocab:6'), talk('n5-t-902', 'vocab:6')] }
  const isTalk = (q: Question) => mixOf(q).group === 'talk'
  const both = [
    ['words', (o: object, seed: number) => buildVocabPractice(words, { extra, ...o }, mulberry32(seed))],
    ['grammar', (o: object, seed: number) => buildGrammarPractice(points, { extra, ...o }, mulberry32(seed))],
  ] as const

  it.each(both)('%s: one at most, its questions one after the other, and another one the next time', (_, build) => {
    let map: AskedMap = {}
    const met: string[] = []
    for (let r = 0; r < 4; r++) {
      const qs = build({ memory: memoryOf(map) }, r + 1)
      const at = qs.flatMap((q, i) => (isTalk(q) ? [i] : []))
      expect(qs.length).toBeLessThanOrEqual(15)
      if (r < 2) expect(at).toHaveLength(2)
      if (at.length) {
        expect(at[at.length - 1] - at[0]).toBe(at.length - 1)
        const mine = at.map((i) => qs[i] as McQuestion)
        expect(new Set(mine.map((q) => q.passage!.id)).size).toBe(1)
        expect(mine.map((q) => q.qid)).toEqual([...mine.map((q) => q.qid)].sort())
        met.push(mine[0].passage!.id)
      }
      map = qs.reduce((m, q) => withAsked(m, askedSigs(q), { round: 100 + r, result: 'right' }), map)
    }
    expect(met.slice(0, 2).sort()).toEqual(['n5-t-901', 'n5-t-902'])
    // Both were asked: they do not come back while there is something new.
    expect(met).toHaveLength(2)
  })

  it.each(both)('%s: the switch for daily life and "JLPT questions only" leave it out', (_, build) => {
    for (const prefs of [typePrefs(['life'], {}, true), typePrefs(switchesFor('jlpt'), {}, true, 'jlpt')]) for (let s = 0; s < 5; s++) expect(build({ prefs }, s).some(isTalk)).toBe(false)
  })

  it('stands above the question like a reading text, and trains no word of its own', () => {
    const [q] = dialogueQuestions(extra.dialogues[0], rng())
    expect(q).toMatchObject({ key: 'talk:n5-t-901:0', variant: 'reading', itemIds: [], passage: { id: 'n5-t-901', paragraphs: extra.dialogues[0].lines.map((l) => l.ja) } })
    expect(q.options[q.answer]).toMatchObject({ t: 'loc', text: { en: 'right' } })
    expect(q.explain).toBeDefined()
    expect(q.prompt).toBeUndefined()
  })

  it('a lesson is done only with its sentences and its talk', () => {
    const more: ExtraFile = { sentences: [{ ...medicine, item: words[0].id }], dialogues: [extra.dialogues[0]] }
    const all = vocabCandidates(words, { extra: more }, mulberry32(1))
    const map = (skip: string) => all.filter((c) => !c.sig.startsWith(skip)).reduce((m, c) => withAsked(m, askedSigs(c.q), { round: 5, result: 'right' }), {} as AskedMap)
    expect(lessonDone('vocab', words, { extra: more }, memoryOf(map('none')))).toBe(true)
    expect(lessonDone('vocab', words, { extra: more }, memoryOf(map('talk:')))).toBe(false)
    expect(lessonDone('vocab', words, { extra: more }, memoryOf(map('sent:')))).toBe(false)
  })
})

describe.each(LEVELS)('the sentences and talks of %s', (level) => {
  const file = ExtraFileSchema.parse(dataFile(`extra/${level.toLowerCase()}.json`))
  const topics = loadTopics()
  const readers = (['other', 'chinese'] as const).map((r) => LEVELS.map((l) => loadLevel(l, topics, r)).filter((d): d is LevelData => !!d))
  const items = itemsOf(readers[0])

  it('ask only what two judges passed, each sentence once', () => {
    const qs = [...file.sentences.flatMap((s) => extraQuestions(s, (items.words.get(s.item) ?? items.points.get(s.item))!, mulberry32(3))), ...file.dialogues.flatMap((d) => dialogueQuestions(d, mulberry32(3)))]
    expect(qs.map(judgedProblem).filter(Boolean)).toEqual([])
    expect(new Set(qs.map(signature)).size).toBe(qs.length)
  })

  it('wait for the lesson that teaches the last word or form in them', async () => {
    if (!file.sentences.length && !file.dialogues.length) return
    const tokenizer = (await loadTokenizer()) as unknown as FullTokenizer
    const first = (key: string) => {
      const [kind, n] = key.split(':')
      const d = readers[0].find((x) => x.level === level)!
      return (kind === 'vocab' ? d.vocab : d.grammar.points).filter((x) => x.lesson === Number(n)).slice(0, 1).map((x) => x.id)
    }
    const places = placeTexts(
      [...file.sentences.map((s) => ({ id: s.id, items: [s.item], texts: extraTexts(s) })), ...file.dialogues.map((d) => ({ id: d.id, items: first(d.lesson), texts: dialogueTexts(d) }))],
      level,
      readers,
      new FormDetector(tokenizer, vocabWords()),
      new GrammarDetector(readers[0], tokenizer),
    )
    const wrong = [...file.sentences, ...file.dialogues].filter((x) => places.get(x.id)?.step !== x.step).map((x) => `${x.id} ${x.step} ${JSON.stringify(places.get(x.id))}`)
    // (Fewer options after judging can only make a sentence ready earlier: npx tsx scripts/extra.ts place moves it.)
    expect(wrong).toEqual([])
  }, 60_000)
})

describe('the checker of drafts', () => {
  const items = itemsOf(LEVELS.map((l) => loadLevel(l, new Map())).filter((d): d is LevelData => !!d))
  const check = async (text: string) => {
    const tokenizer = (await loadTokenizer()) as unknown as FullTokenizer
    return [...parseSentences(text, 'N5', items).flatMap((x) => (x.value.id = 'n5-s-9000', x.problems.length ? x.problems : sentenceProblems(x.value, items, tokenizer))), ...parseDialogues(text).flatMap((x) => (x.value.id = 'n5-t-900', x.problems.length ? x.problems : dialogueProblems(x.value)))]
  }
  const good = `# 薬(くすり)
ja: {朝|あさ}ごはんのあと、《{薬|くすり}》を{飲|の}みます。
mean: I take medicine after breakfast. | 早餐後我吃藥。
wrong: {切手|きって} / {雑誌|ざっし} / {時計|とけい}`

  it('takes a good sentence and refuses others', async () => {
    expect(await check(good)).toEqual([])
    expect((await check(good.replace('{薬|くすり}》', '{水|みず}》'))).join()).toContain('is not a form of 薬')
    expect((await check(good.replace('《{薬|くすり}》', '{薬|くすり}'))).join()).toContain('《 》')
    expect((await check(good.replace('{雑誌|ざっし}', '{切手|きって}'))).join()).toContain('not all different')
    expect((await check(good.replace('。\nmean', '\nmean'))).join()).toContain('no 。')
    expect((await check(good.replace(' | 早餐後我吃藥。', ''))).join()).toContain('English and Chinese')
    expect((await check(good.replace('早餐後我吃藥。', '早上說『おはよう』。'))).join()).toContain('stands in 「 」')
    expect(await check(good.replace('早餐後我吃藥。', '他說『我吃藥』。'))).toEqual([])
    const said = (end: string) => good.replace('{朝|あさ}ごはんのあと、', '「{朝|あさ}ごはんのあと、').replace('{飲|の}みます。', `{飲|の}みます。${end}`)
    expect(await check(said('」'))).toEqual([])
    expect((await check(said('」。'))).join()).toContain('no 。 after')
  })

  it('refuses a talk whose right answer is the longest, or stands there in characters', async () => {
    const t = `## vocab:6
scene: At a shop. | 在店裡。
- これをください。 = This one, please. | 請給我這個。
- はい、どうぞ。 = Here you are. | 好的，請。
- いくらですか。 = How much is it? | 多少錢？
- {百円|ひゃくえん}です。 = It is 100 yen. | 100日圓。
ask: What does the customer ask? | 客人問什麼？
right: The price | 價錢
wrong: The time | 時間 / The way | 怎麼走 / The name | 名字
why: いくら asks for a price. | 「いくら」是問價錢。`
    expect(await check(t)).toEqual([])
    expect((await check(t.replace('right: The price | 價錢', 'right: The price of the thing on the shelf over there | 那邊架子上那個東西的價錢是多少'))).join()).toContain('clearly the longest')
    expect((await check(t.replace('- いくらですか。 = How much is it? | 多少錢？\n', ''))).join()).toMatch(/lines/)
  })
})
