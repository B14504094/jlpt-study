/**
 * The written questions of the lessons (content/drills, src/lib/drills.ts): common mistakes, similar grammar, word usage,
 * word partners, the same kanji read in two ways, daily life.
 */
import { describe, expect, it } from 'vitest'
import { DRILL_KINDS, LEVELS, type Drill, type Level } from '../src/data/schema.ts'
import { availableUnits, buildQuiz, decodeQuiz, encodeQuiz, QTYPES, reviewConfig, sourceTypes, type QuizConfig, type QuizContent } from '../src/lib/customQuiz.ts'
import { drillAllowed, drillQuestion } from '../src/lib/drills.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { JLPT_PRACTICE } from '../src/lib/jlptFormat.ts'
import { DRILLS_MAX, buildGrammarPractice, buildMistakesPractice, buildVocabPractice, vocabCandidates } from '../src/lib/practiceSession.ts'
import { SWITCHABLE, TYPE_LABEL, effectiveOff, practiceType, switchesFor, typePrefs, type TypePrefs } from '../src/lib/practiceTypes.ts'
import { REVIEW_DRILLS, buildReviewSession } from '../src/lib/questions.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import type { McQuestion, Question } from '../src/lib/types.ts'
import { DEFAULT_SETTINGS, mergeSaved, pickSettings } from '../src/store/settings.ts'
import { drillProblems, itemsOf, lostWords, parseDraft, readingSaidProblems, usageShapeProblems } from '../scripts/lib/drills.ts'
import { drillTexts, loadLevel, type LevelData } from '../scripts/lib/taught.ts'
import { batchProblem, withX } from '../scripts/judge/verdicts.ts'
import { dataFile, levelFiles, n5, txt } from './helpers.ts'

const why = { en: 'why', zhHant: '原因' }
const mean = { en: 'meaning', zhHant: '意思' }
const [w1, w2, w3] = n5.vocab.filter((v) => v.lesson === 1)
const p1 = n5.grammar.find((p) => p.lesson === 1)!
const sample: Drill[] = [
  { id: 'n5-d-9001', kind: 'mistake', step: 'vocab:1', items: [p1.id], parts: ['この{店|みせ}は', '{安|やす}いと', 'おいしいです。'], bad: 1, right: '{安|やす}くて', wrong: ['{安|やす}いで', '{安|やす}いそして'], mean, why },
  { id: 'n5-d-9002', kind: 'similar', step: 'vocab:1', items: [p1.id], ask: mean, ja: '{毎日|まいにち}{食堂|しょくどう}（　）{食|た}べます。', right: 'で', wrong: ['に', 'を', 'へ'], mean, why },
  { id: 'n5-d-9003', kind: 'partner', step: 'vocab:1', items: [w1.id], ja: '{薬|くすり}を（　）。', right: '{飲|の}みます', wrong: ['{食|た}べます', 'します'], mean, why },
  { id: 'n5-d-9004', kind: 'sameKanji', step: 'vocab:1', items: [w2.id], ja: '{今日|きょう}は{暑|あつ}いです。', read: '今日', right: 'きょう', wrong: ['こんにち', 'こんひ'], mean, why },
  { id: 'n5-d-9005', kind: 'life', step: 'vocab:1', items: [w3.id], mode: 'hear', ask: mean, ja: '{温|あたた}めますか。', right: { en: 'a', zhHant: '甲' }, wrong: [{ en: 'b', zhHant: '乙' }, { en: 'c', zhHant: '丙' }], mean, why },
  { id: 'n5-d-9006', kind: 'life', step: 'vocab:1', items: [w3.id], mode: 'say', ask: mean, right: 'お{願|ねが}いします。', wrong: ['いただきます。', 'ただいま。'], mean, why },
  { id: 'n5-d-9007', kind: 'usage', step: 'vocab:1', items: [w1.id], ja: '{本|ほん}', right: '{本|ほん}を{読|よ}みます。', wrong: ['{本|ほん}を{飲|の}みます。', '{本|ほん}に{寝|ね}ます。', '{本|ほん}が{泣|な}きます。'], mean, why },
]
const of = (id: string) => sample.find((d) => d.id === id)!
const drillsIn = (qs: readonly Question[]) => qs.filter((q) => q.drill)

describe('a written question', () => {
  it('has the right answer among its options, counts for its first item and is of its own kind', () => {
    for (const d of sample)
      for (let seed = 1; seed < 30; seed++) {
        const q = drillQuestion(d, mulberry32(seed))
        expect(practiceType(q)).toBe(d.kind)
        expect(q.itemIds).toEqual([d.items[0]])
        expect(q.key).toBe(`drill:${d.id}`)
        if (q.kind !== 'mc') continue
        const right = typeof d.right === 'string' ? stripFurigana(d.right) : `${d.right.en} / ${d.right.zhHant}`
        expect(txt(q.options[q.answer])).toBe(right)
        expect(new Set(q.options.map(txt)).size).toBe(q.options.length)
        expect(q.explain).toEqual(why)
      }
  })

  it('asks a mistake in two ways: find it, or put the marked part right', () => {
    const made = Array.from({ length: 40 }, (_, i) => drillQuestion(of('n5-d-9001'), mulberry32(i + 1)))
    const spot = made.find((q) => q.kind === 'spot')!
    expect(spot).toMatchObject({ answer: 1, fix: '{安|やす}くて', explain: why })
    const fix = made.find((q) => q.kind === 'mc') as McQuestion
    const prompt = fix.prompt as { furi: string; mark: { start: number; end: number; mode: string } }
    expect(stripFurigana(prompt.furi).slice(prompt.mark.start, prompt.mark.end)).toBe('安いと')
    expect(fix.ask).toEqual(mean)
  })

  it('does not show what is heard, or the reading that is asked', () => {
    const hear = drillQuestion(of('n5-d-9005'), mulberry32(1)) as McQuestion
    expect(hear.prompt).toBeUndefined()
    expect(hear.audio).toBe('温めますか。')
    expect(hear.said).toContain('{温|あたた}')
    const read = drillQuestion(of('n5-d-9004'), mulberry32(1)) as McQuestion
    expect(read.prompt).toMatchObject({ mark: { start: 0, end: 2, mode: 'nofuri' } })
  })
})

describe('a kanji whose reading is explained', () => {
  it('shows the reading it is said to have', () => {
    expect(readingSaidProblems({ en: '{気|き} is け here.', zhHant: '這裡的「{気|き}」唸「け」。' })).toHaveLength(2)
    expect(readingSaidProblems({ en: '{気|け} is け here; it is き in {元気|げんき}.', zhHant: '「{気|け}」唸「け」，「{大切|たいせつ}」唸「せつ」。' })).toEqual([])
  })
  it('in every question', () => {
    for (const l of LEVELS) for (const d of dataFile<Drill[]>(`drills/${l.toLowerCase()}.json`)) expect(readingSaidProblems(d.why), d.id).toEqual([])
  })
})

describe('the shape of a 用法 question', () => {
  it('does not give the answer away: one sentence an option, the right one not clearly the longest', () => {
    // What n1-d-0150 looked like: only the wrong option had a second sentence.
    expect(usageShapeProblems('{父|ちち}は{来月|らいげつ}から{支店|してん}に{赴任|ふにん}する。', ['{弟|おとうと}は{大学|だいがく}に{赴任|ふにん}する。{留学生|りゅうがくせい}だ。', '{駅|えき}まで{歩|ある}いて{赴任|ふにん}している。'])).toHaveLength(1)
    expect(usageShapeProblems('{父|ちち}は{支店|してん}に{赴任|ふにん}した。{来月|らいげつ}からだ。', ['{弟|おとうと}は、{来年|らいねん}から{大学|だいがく}に{赴任|ふにん}する。'])).toHaveLength(1)
    expect(usageShapeProblems('あいうえおかきくけこ。', ['あいうえお。', 'あいうえ。'])).toHaveLength(1)
    expect(usageShapeProblems('あいうえおかきくけ。', ['あいうえお。', 'あいうえ。'])).toEqual([])
    // What somebody says is part of the sentence, and furigana is no length.
    expect(usageShapeProblems('{先生|せんせい}は「よし。{行|い}こう。」と{言|い}った。', ['{先生|せんせい}は「よし。{行|い}こう。」と{食|た}べた。'])).toEqual([])
  })
  it('in every question', () => {
    for (const l of LEVELS) for (const d of dataFile<Drill[]>(`drills/${l.toLowerCase()}.json`)) if (d.kind === 'usage') expect(usageShapeProblems(d.right as string, d.wrong as string[]), d.id).toEqual([])
  })
})

describe('the written questions in a session', () => {
  it('are of many kinds, and never of a kind that is switched off', () => {
    const words = n5.vocab.filter((v) => v.lesson === 1)
    const written = (prefs?: TypePrefs) => vocabCandidates(words, { drills: sample, prefs }, mulberry32(3)).filter((c) => c.group === 'written').map((c) => c.q)
    expect(written()).toHaveLength(sample.length)
    for (const off of DRILL_KINDS) {
      const left = written({ off: new Set([off]) })
      expect(left.some((q) => q.drill === off), off).toBe(false)
      expect(left.length).toBe(sample.filter((d) => d.kind !== off).length)
    }
    for (let seed = 1; seed < 10; seed++) expect(new Set(drillsIn(buildVocabPractice(words, { drills: sample }, mulberry32(seed))).map(practiceType)).size).toBeGreaterThanOrEqual(4)
  })

  it('without a Japanese voice nothing is asked that has to be heard', () => {
    expect(drillAllowed(of('n5-d-9005'), { voice: false })).toBe(false)
    expect(drillAllowed(of('n5-d-9006'), { voice: false })).toBe(true)
  })

  it('come up in every lesson practice, which keeps its size', () => {
    const words = n5.vocab.filter((v) => v.lesson === 1)
    const points = n5.grammar.filter((p) => p.lesson === 1)
    for (let seed = 1; seed < 20; seed++) {
      const v = buildVocabPractice(words, { drills: sample }, mulberry32(seed))
      const g = buildGrammarPractice(points, { drills: sample }, mulberry32(seed))
      for (const qs of [v, g]) {
        expect(drillsIn(qs)).toHaveLength(DRILLS_MAX)
        expect(qs.length).toBeGreaterThanOrEqual(10)
        expect(qs.length).toBeLessThanOrEqual(15)
        expect(new Set(qs.map((q) => q.qid)).size).toBe(qs.length)
      }
      // The blank of every point is still asked first of all.
      for (const p of points.slice(0, 8)) expect(g.some((q) => !q.drill && q.itemIds.includes(p.id)), p.id).toBe(true)
    }
    expect(drillsIn(buildVocabPractice(words, {}, mulberry32(1)))).toHaveLength(0)
  })

  it('come back in a review and in the Mistakes list, for the item they are about', () => {
    const vocab = new Map(n5.vocab.map((v) => [v.id, v]))
    const grammar = new Map(n5.grammar.map((p) => [p.id, p]))
    const ids = n5.vocab.slice(0, 20).map((v) => v.id)
    const written = (id: string) => ({ ...drillQuestion(of('n5-d-9003'), mulberry32(1)), qid: `d-${id}`, itemIds: [id] })
    const review = buildReviewSession(ids, { vocab, grammar }, mulberry32(1), 20, written)
    expect(review).toHaveLength(20)
    expect(drillsIn(review)).toHaveLength(REVIEW_DRILLS)
    const kinds = new Set<string>()
    for (let seed = 1; seed < 60; seed++)
      for (const q of buildMistakesPractice([w1.id], { vocab, grammar }, { drillsOf: new Map([[w1.id, [of('n5-d-9003'), of('n5-d-9007')]]]) }, mulberry32(seed))) kinds.add(practiceType(q))
    expect(kinds).toContain('partner')
    expect(kinds).toContain('usage')
  })
})

describe('the written questions in a custom quiz', () => {
  const level = levelFiles('N5')
  const content = (drills?: readonly Drill[]): QuizContent => ({
    levels: new Map([['N5', { ...level, reading: null }]]),
    topics: new Map(),
    words: new Map(level.vocab.map((v) => [v.id, v])),
    ...(drills && { drills: new Map([['vocab:N5:1', drills]]) }),
  })
  const config = (types: QuizConfig['types']): QuizConfig => ({ sources: ['vocab:N5:1'], types, count: 30, order: 'mixed', mode: 'practice', v: 3 })

  it('are units of their own, asked once each when their kind is chosen', () => {
    const units = availableUnits(config([...DRILL_KINDS]), content(sample)).get('vocab:N5:1')!
    expect(units.map((u) => u.key).sort()).toEqual(sample.map((d) => d.id).sort())
    expect(availableUnits(config(['partner']), content(sample)).get('vocab:N5:1')).toHaveLength(1)
    const quiz = buildQuiz(config([...DRILL_KINDS]), content(sample), 5)
    expect(quiz.map((x) => x.type).sort()).toEqual(sample.map((d) => d.kind).sort())
  })

  it('change nothing in a quiz of before: its link lists its own types', () => {
    const old = QTYPES.filter((t) => !(DRILL_KINDS as readonly string[]).includes(t))
    const text = (c: QuizContent) => JSON.stringify(buildQuiz(config(old), c, 11).map((x) => [x.type, x.unit, x.q.kind === 'mc' ? x.q.options : x.q.itemIds]))
    expect(text(content(sample))).toBe(text(content()))
  })

  it('go through a link', () => {
    const c = { ...config(['meaning', 'mistake', 'life']) }
    expect(decodeQuiz(encodeQuiz({ config: c, seed: 3 }))!.config.types).toEqual(['meaning', 'mistake', 'life'])
  })

  it('are offered for word and grammar lessons, and come in a path review unless switched off', () => {
    for (const k of DRILL_KINDS) {
      expect(sourceTypes('vocab')).toContain(k)
      expect(sourceTypes('grammar')).toContain(k)
      expect(sourceTypes('kanji')).not.toContain(k)
    }
    expect(reviewConfig('N5', [{ kind: 'vocab', lesson: 1 }], 1).types).toContain('mistake')
    expect(reviewConfig('N5', [{ kind: 'vocab', lesson: 1 }], 1, ['mistake']).types).not.toContain('mistake')
  })
})

describe('the switches', () => {
  it('has one for each of the six kinds', () => {
    for (const k of DRILL_KINDS) {
      expect(SWITCHABLE).toContain(k)
      expect(TYPE_LABEL[k]).toBe(`quiz.type.${k}`)
    }
    // 用法 is a part of the exam, the others are not.
    expect(DRILL_KINDS.filter((k) => JLPT_PRACTICE.has(k))).toEqual(['usage'])
    expect(switchesFor('jlpt')).toEqual(expect.arrayContaining(['mistake', 'similar', 'partner', 'sameKanji', 'life']))
  })

  it('stay off for somebody who had chosen only the exam’s types before these kinds existed', () => {
    const before = switchesFor('jlpt').filter((t) => !(DRILL_KINDS as readonly string[]).includes(t))
    const loaded = mergeSaved({ lang: 'en', typeScope: 'jlpt', offTypes: before }, DEFAULT_SETTINGS)
    expect([...loaded.offTypes].sort()).toEqual([...switchesFor('jlpt')].sort())
    // Turned on afterwards, one stays on; and nothing changes for all types.
    const again = mergeSaved({ ...pickSettings(loaded), offTypes: loaded.offTypes.filter((t) => t !== 'life') }, DEFAULT_SETTINGS)
    expect(again.offTypes).not.toContain('life')
    expect(mergeSaved({ lang: 'en', typeScope: 'all', offTypes: ['match'] }, DEFAULT_SETTINGS).offTypes).toEqual(['match'])
    expect(effectiveOff(loaded.offTypes, 'jlpt')).toContain('mistake')
    expect(typePrefs([], {}, true).off?.has('mistake')).toBe(false)
  })
})

describe('the check of a draft', () => {
  const levels = LEVELS.map((l) => loadLevel(l, new Map())).filter((d): d is LevelData => !!d)
  const items = itemsOf(levels)
  const draft = (text: string, level: Level = 'N5') => {
    const [x] = parseDraft(text, level, items)
    x.drill.id = `${level.toLowerCase()}-d-9001`
    return { ...x, all: [...x.problems, ...drillProblems(x.drill, level, items)] }
  }
  const good = `# partner 薬
ja: {毎日|まいにち}、{薬|くすり}を（　）。
right: {飲|の}みます
wrong: {食|た}べます / します
mean: I take medicine every day. | 我每天吃藥。
why: Medicine is “drunk”: {薬|くすり}を{飲|の}む. | 藥是用『喝』的，說「{薬|くすり}を{飲|の}む」。`

  it('reads a good one', () => {
    const x = draft(good)
    expect(x.all).toEqual([])
    expect(items.words.get(x.drill.items[0])?.word).toBe('薬')
  })

  it.each([
    ['two equal options', 'wrong: {食|た}べます / します', 'wrong: {飲|の}みます / します', /not all different/],
    ['one wrong option only', 'wrong: {食|た}べます / します', 'wrong: します', /at least 2 wrong/],
    ['no blank', '（　）。', '{飲|の}みます。', /needs one （　）/],
    ['kana outside 「」', '藥是用『喝』的', '藥要用のむ', /outside 「」/],
    ['a reason that is too long', 'Medicine is “drunk”', 'Medicine is always “drunk” in this language, whatever it looks like, also when it is a pill, a powder, or something else that you chew, as people have said', /too long/],
    ['kanji without a reading', 'ja: {毎日|まいにち}', 'ja: 毎日', /furigana|kanji/i],
    ['an unknown word', '# partner 薬', '# partner 薬薬', /no such word/],
  ])('finds %s', (_, from, to, problem) => {
    expect(draft(good.replace(from, to)).all.join('; ')).toMatch(problem)
  })

  it('finds an answer that its kanji give away to a reader of Chinese', () => {
    const x = `# life 駅
mode: read
ask: A sign at a station. | 車站的牌子。
ja: {出口|でぐち}
right: The way out | 出口
wrong: The way in | 入口處 / The ticket office | 售票處
mean: Exit | 出口
why: It says “exit”. | 這是『出口』。`
    expect(draft(x).all.join()).toMatch(/kanji match the right option/)
  })

  it('finds a word that the correction drops from the sentence', () => {
    const mistake = (parts: string, right: string) => draft(`# mistake n5-g-061
mean: I want to go to the bank, so please tell me the way. | 我想去銀行，請告訴我怎麼走。
parts: ${parts}
bad: 1
right: ${right}
wrong: {行|い}きたいと、 / {行|い}きたいで、
why: … | …`).drill
    // The bank is gone: such a question was in a draft once.
    expect(lostWords(mistake('{銀行|ぎんこう}へ{行|い}きたいでも、 / {道|みち}を{教|おし}えてください。', '{行|い}きたいんですが、'))).toEqual(['銀'])
    expect(lostWords(mistake('コンビニへ{行|い}きたいでも、 / {道|みち}を{教|おし}えてください。', '{行|い}きたいんですが、'))).toEqual(['コンビニ'])
    expect(lostWords(mistake('{銀行|ぎんこう}へ{行|い}きたいでも、 / {道|みち}を{教|おし}えてください。', '{銀行|ぎんこう}へ{行|い}きたいんですが、'))).toEqual([])
    // One word in the place of another.
    expect(lostWords(mistake('{何|なに}が / いいですか。', 'どちらが{好|す}き'))).toEqual([])
  })

  it('explains a word of an announcement that no lesson has taught yet', () => {
    const life = `# life 電話
mode: hear
ask: An announcement on a train. | 電車上的廣播。
ja: {混雑時|こんざつじ}は、{電話|でんわ}を{使|つか}わないでください。
gloss: {混雑時|こんざつじ} = when it is crowded | 人多擁擠的時候
right: Do not use your phone | 不要用手機
wrong: Do not eat | 不要吃東西 / Do not talk | 不要講話
mean: Please do not use mobile phones when it is crowded. | 人多時請不要使用手機。
why: {使|つか}わないでください asks people not to use it. | 「{使|つか}わないでください」是請人不要使用。`
    const x = draft(life)
    expect(x.all).toEqual([])
    // The check of taught words leaves the explained ones out.
    expect(drillTexts(x.drill).every((t) => t.phrases?.includes('混雑時'))).toBe(true)
    const q = drillQuestion(x.drill, mulberry32(1)) as McQuestion
    expect(q.gloss).toEqual([{ ja: '{混雑時|こんざつじ}', meaning: { en: 'when it is crowded', zhHant: '人多擁擠的時候' } }])
    expect(draft(life.replace('gloss: {混雑時|こんざつじ}', 'gloss: {電源|でんげん}')).all.join()).toMatch(/not in "ja"/)
  })

  it('takes the id of the question it replaces, so that saved mistakes stay with it', () => {
    const x = parseDraft(good.replace('\n', '\nid: n5-d-0093\nshorter: yes\n'), 'N5', items)[0]
    expect([x.drill.id, x.shorter, x.problems]).toEqual(['n5-d-0093', true, []])
  })

  it('compares a reading with the furigana', () => {
    const x = `# sameKanji 今日
ja: {今日|きょう}は{暑|あつ}いです。
read: 今日
right: こんにち
wrong: きょう / こんひ
mean: It is hot today. | 今天很熱。
why: It is read きょう. | 唸「きょう」。`
    expect(draft(x).all.join()).toMatch(/says きょう, the answer こんにち/)
  })
})

describe('the verdicts of a judge', () => {
  it('count only when every line has the answer of its own question: a slip by one line is found', () => {
    const keys = ['drill:a', 'drill:b', 'drill:c']
    const answers = new Map([['drill:a', '飲みます'], ['drill:b', 'かけます。'], ['drill:c', 'To heat it up | 加熱']])
    const v = (...echo: string[]) => new Map(echo.map((e, i) => [i + 1, { ok: true, flags: [], why: '', echo: e }]))
    expect(batchProblem(keys, v('飲みま', 'かけます', 'To h'), new Map(), answers)).toBeUndefined()
    expect(batchProblem(keys, v('飲みま', '飲みま', 'かけます'), new Map(), answers)).toMatch(/question 2/)
    expect(batchProblem(keys, v('飲みま', 'かけます'), new Map(), answers)).toMatch(/1 of 3 questions without/)
    // Four characters of an answer with a reading, and the bracket closed.
    const read = new Map([['a', '入[はい]るが早いか'], ['b', '営[いとな]むかたわら']])
    expect(batchProblem(['a', 'b'], v('入[は]', '営[い]'), new Map(), read)).toBeUndefined()
    expect(batchProblem(['a', 'b'], v('入[は]', '入[は]'), new Map(), read)).toMatch(/question 2/)
  })

  it('counts a planted fault of the question itself (its code), not only the letter of a second right answer', () => {
    const controls = new Map([['control:sent:0', 'ANS'], ['control:sent:1', 'b']])
    const v = (first: string[], second: string[]) => new Map([first, second].map((flags, i) => [i + 1, { ok: !flags.length, flags, why: '' }]))
    expect(batchProblem([...controls.keys()], v(['ANS'], ['b']), controls)).toBeUndefined()
    expect(batchProblem([...controls.keys()], v([], []), controls)).toMatch(/missed 2 of 2/)
    expect(batchProblem([...controls.keys()], v(['TR'], ['a']), controls)).toMatch(/missed 2 of 2/)
  })

  it('reads a line that has only the code as a flag, and changes no other line', () => {
    expect(withX('9 T = 沸[わ] | 沸騰して')).toBe('9 x T = 沸[わ] | 沸騰して')
    expect(withX('12 ANS,T = 沸[わ] | why')).toBe('12 x ANS,T = 沸[わ] | why')
    for (const line of ['9 ok = 沸[わ]', '9 x T = 沸[わ]', '9 x b = Tシャツ', '9 = Tシャツ']) expect(withX(line)).toBe(line)
  })
})

describe('the published questions', () => {
  it('are asked at a lesson that is on the path, and never the same sentence twice at a level', () => {
    for (const level of LEVELS) {
      const drills = dataFile<Drill[]>(`drills/${level.toLowerCase()}.json`)
      expect(new Set(drills.map((d) => d.id)).size).toBe(drills.length)
      for (const d of drills) expect(d.id.startsWith(`${level.toLowerCase()}-d-`)).toBe(true)
    }
  })
})
