/**
 * The two learner profiles (src/lib/readerPath.ts): a reader of Chinese gets shorter kanji lessons and path; every
 * other learner gets the full kanji content. The kanji groups, the merged path, the drills of both profiles and
 * the saved setting.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { KanjiFileSchema, PathFileSchema, type Kanji, type Level, type VocabItem } from '../src/data/schema.ts'
import { buildExport, parseExport } from '../src/lib/backup.ts'
import { stepSources } from '../src/lib/customQuiz.ts'
import { kanjiQuestionForId, kanjiTypedReadingQuestion } from '../src/lib/kanjiDrill.ts'
import { buildKanjiPractice } from '../src/lib/kanjiPractice.ts'
import { checkTyped } from '../src/lib/practiceGen.ts'
import { FOLDED_MAX, buildVocabPractice, vocabCandidates } from '../src/lib/practiceSession.ts'
import { practiceType } from '../src/lib/practiceTypes.ts'
import { besideStep, finishedSkips, pathStepKey, skipKeys, stepLink, stepState, type PathInput } from '../src/lib/path.ts'
import { KANJI_TAGS, differs, kanjiLessons, meaningKnown, readWithProblems, readerPath, readingsOnly, stepCounts, stepKanji, wordsToWatch, type KanjiTag } from '../src/lib/readerPath.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { foldKanji, type FoldSource } from '../src/lib/foldedKanji.ts'
import { wordTags } from '../src/lib/search.ts'
import type { TypeQuestion } from '../src/lib/types.ts'
import { groupMatches } from '../src/lib/wordList.ts'
import { newCard } from '../src/lib/srs.ts'
import { DEFAULT_SETTINGS, mergeSaved, pickSettings } from '../src/store/settings.ts'
import { KANJI_LESSON_MOVES, REVIEW_MOVES } from '../src/data/kanjiLessonMoves.ts'
import { migrateProgress } from '../src/data/movedIds.ts'
import { migrateQuizzes } from '../src/store/quizzes.ts'
import { kanjiLayout, mainLessons, wordChars } from '../scripts/lib/kanjiLayout.ts'
import { KOKUJI, tagProblems } from '../scripts/lib/checks.ts'
import { foldedLevels } from '../scripts/lib/taught.ts'
import { zhOf, zhContext } from '../scripts/lib/zhWords.ts'
import { applyReaderRuns } from '../scripts/lib/readerMerge.ts'
import { levelFiles, n5 } from './helpers.ts'

const read = (p: string): unknown => JSON.parse(readFileSync(fileURLToPath(new URL(`../${p}`, import.meta.url)), 'utf8'))
const LEVELS: Level[] = ['N5', 'N4', 'N3', 'N2', 'N1']
const kanjiOf = (l: Level) => KanjiFileSchema.parse(read(`src/data/kanji/${l.toLowerCase()}.json`)).kanji
const pathOf = (l: Level) => PathFileSchema.parse(read(`src/data/path/${l.toLowerCase()}.json`))
const allKanji = new Map(LEVELS.flatMap((l) => kanjiOf(l)).map((k) => [k.char, k]))
const k = (c: string) => allKanji.get(c)!

describe('the kanji tags', () => {
  const has = (c: string, ...tags: KanjiTag[]) => expect(k(c).tags, c).toEqual(tags)
  it('say for every kanji of every level how it differs from Chinese', () => {
    for (const l of LEVELS) for (const x of kanjiOf(l)) for (const t of x.tags) expect(KANJI_TAGS).toContain(t)
    expect(allKanji.size).toBe(2211)
  })

  it('agree with the examples of each kind, and hold every tag that applies', () => {
    for (const c of '山川雨火') has(c)
    for (const c of '学国来読毎') has(c, 'formDiffers')
    for (const c of '込働峠') has(c, 'japanOnly')
    for (const c of '走娘湯私') has(c, 'meaningDiffers')
    // Both another form and another meaning.
    for (const c of '済戻') has(c, 'formDiffers', 'meaningDiffers')
  })

  it('say another meaning only for the kanji itself, not for a word of it that misleads', () => {
    // 一番, 手紙, 勉強, 大丈夫: the words are false friends, their kanji are as in Chinese.
    for (const c of '一百手紙勉強大先生気円') expect(k(c).tags, c).not.toContain('meaningDiffers')
    const word = (w: string) => LEVELS.flatMap((l) => levelFiles(l).vocab).find((v) => v.word === w)!
    for (const w of ['一番', '手紙', '勉強', '大丈夫', '走る', '私']) expect(word(w).zh, w).toBe('false')
  })

  it('agree with the badge of the word the kanji is written in', () => {
    const words = LEVELS.flatMap((l) => levelFiles(l).vocab)
    const badges = (w: string) => words.filter((v) => v.word === w).map((v) => v.zh === 'false')
    const both = { 私: ['私'], 町: ['町'], 走: ['走る'], 娘: ['娘'], 湯: ['湯'], 済: ['済む', '済ませる', '済ます'], 太: ['太い', '太る'], 嵐: ['嵐'], 戻: ['戻る', '戻す'], 叶: ['叶う', '叶える'], 据: ['据える'] }
    const neither = { 扱: ['扱う', '扱い'], 堀: ['堀'], 机: ['机'] }
    for (const [tagged, pairs] of [[true, both], [false, neither]] as const)
      for (const [c, ws] of Object.entries(pairs)) {
        expect(k(c).tags.includes('meaningDiffers'), c).toBe(tagged)
        for (const w of ws) {
          expect(badges(w).length, w).toBeGreaterThan(0)
          expect(new Set(badges(w)), w).toEqual(new Set([tagged]))
        }
      }
  })

  it('give a word the badge only where its main meaning is another one in Chinese', () => {
    const words = LEVELS.flatMap((l) => levelFiles(l).vocab)
    const badge = (w: string) => words.filter((v) => v.word === w).map((v) => v.zh === 'false')
    for (const w of ['床', '株', '勘', '聞く', '若い', '払う', '裏', '変', '僕', '飽きる', '玉', '侍']) expect(badge(w), w).toEqual([true])
    // The same thing in Chinese, or one of the two judges said so.
    for (const w of ['目', '駅', '赤い', '甘い', '辛い', '着る', '〜枚', '皿', '滝', '坂', '顔', '書く', '腕']) expect(badge(w), w).toEqual([false])
    expect(Object.keys(read('content/vocab/false-friends.json') as object)).toHaveLength(101)
  })

  it('explain only words that both judges found to mislead', () => {
    const explained = LEVELS.map((l) => KanjiFileSchema.parse(read(`src/data/kanji/${l.toLowerCase()}.json`)).falseFriends.map((f) => f.ja.replace(/\{([^|}]+)\|[^}]+\}/g, '$1')))
    expect(explained.map((x) => x.length)).toEqual([15, 12, 8, 4, 11])
    const all = explained.flat()
    for (const w of ['手紙', '新聞', '勉強', '約束', '迷惑', '皮肉', '愚痴', '差別', '茶碗']) expect(all, w).toContain(w)
    // (With the words people no longer say: 汽車 still misleads whoever reads it.)
    const words = [...LEVELS.flatMap((l) => levelFiles(l).vocab), ...['n5', 'n4'].flatMap((l) => read(`src/data/old/${l}.json`) as { word: string; reading: string; zh?: string }[])]
    // No explanation without its word.
    for (const w of all) expect(words.some((v) => v.word === w && v.zh === 'false'), w).toBe(true)
    for (const w of ['野菜', '机', '先生', '兄弟', '道具', '事情', '油断', '欧米', '几帳面']) {
      expect(all, w).not.toContain(w)
      expect(words.filter((v) => v.word === w).map((v) => v.zh === 'false'), w).toEqual([false])
    }
    expect(words.filter((v) => v.word === '粋').map((v) => [v.reading, v.zh])).toEqual([['いき', 'false'], ['すい', 'same']])
    for (const w of ['差別', '茶碗']) expect(words.find((v) => v.word === w)!.zh, w).toBe('false')
  })

  it('judge a longer word as a whole, not by one kanji in it', () => {
    const words = LEVELS.flatMap((l) => levelFiles(l).vocab)
    for (const w of ['八百屋', '手ごろ', '図々しい', '着々', '若々しい', '赤ちゃん', '気まぐれ', '寄りかかる', '安っぽい', 'お目にかかる'])
      expect(words.filter((v) => v.word === w).map((v) => v.zh), w).toEqual([undefined])
  })

  it('mark every kanji written otherwise in Taiwan, whatever else is true of it', () => {
    for (const x of allKanji.values()) expect(x.tags.includes('formDiffers'), x.char).toBe(!!x.tw && !KOKUJI.has(x.char))
  })

  it('mark as Japan-only only the kanji made in Japan, not rare Chinese ones', () => {
    expect([...allKanji.values()].filter((x) => x.tags.includes('japanOnly')).map((x) => x.char).sort()).toEqual([...'込働峠塀枠笹凪匁柾麿'].sort())
    for (const c of '萩槙栞柊澪') expect(k(c).tags, c).not.toContain('japanOnly')
  })

  it('name the words that are false friends', () => {
    const words = [{ w: '番号', zh: 'same' as const }, { w: '順番' }, { w: '一番', zh: 'false' as const }]
    expect(wordsToWatch(words).map((x) => x.w)).toEqual(['一番'])
  })

  it('are checked against the Taiwan form, OpenCC and the list of kanji made in Japan', () => {
    expect(tagProblems({ char: '山', tags: [] })).toEqual([])
    expect(tagProblems({ char: '気', tags: ['formDiffers', 'meaningDiffers'], tw: '氣' })).toEqual([])
    expect(tagProblems({ char: '気', tags: ['meaningDiffers', 'formDiffers'], tw: '氣' })).toEqual([expect.stringContaining('in the order')])
    expect(tagProblems({ char: '気', tags: ['formDiffers'] })).toEqual([expect.stringContaining('needs "tw"'), expect.stringContaining('OpenCC writes it 氣')])
    expect(tagProblems({ char: '学', tags: ['meaningDiffers'], tw: '學' })).toEqual([expect.stringContaining('needs the tag "formDiffers"')])
    expect(tagProblems({ char: '込', tags: [], tw: '入' })).toContainEqual(expect.stringContaining('japanOnly'))
    expect(tagProblems({ char: '萩', tags: ['japanOnly'] })).toEqual([expect.stringContaining('made in Japan')])
    // OpenCC's old form that Taiwan does not use (研 → 硏) is on the list.
    expect(tagProblems({ char: '研', tags: [] })).toEqual([])
  })
})

describe('words for readers of Chinese', () => {
  const ctx = zhContext(LEVELS.map((l) => read(`content/kanji/${l.toLowerCase()}/notes.json`) as Parameters<typeof zhContext>[0][number]), ['n3-v-1107'])
  it('are the same when their Taiwan spelling is their Chinese meaning, false friends from the notes', () => {
    expect(zhOf('x', '学生', 'がくせい', ['學生'], ctx)).toBe('same')
    expect(zhOf('x', '天気', 'てんき', ['天氣'], ctx)).toBe('same')
    expect(zhOf('x', '手紙', 'てがみ', ['信'], ctx)).toBe('false')
    expect(zhOf('x', '勉強', 'べんきょう', ['讀書', '學習'], ctx)).toBe('false')
    // On the list of words that mislead (content/vocab/false-friends.json), by id.
    expect(zhOf('n3-v-1107', '床', 'ゆか', ['地板'], ctx)).toBe('false')
    expect(zhOf('x', '床', 'ゆか', ['地板'], ctx)).toBeUndefined()
    // An explained word is one reading: 粋 (いき) is stylish, 粋 (すい) the essence, as in Chinese.
    expect(zhOf('x', '粋', 'いき', ['瀟灑'], ctx)).toBe('false')
    expect(zhOf('x', '粋', 'すい', ['精粹'], ctx)).toBe('same')
    expect(zhOf('x', 'ひらがな', 'ひらがな', ['平假名'], ctx)).toBeUndefined()
  })

  it('are flagged in the built data', () => {
    const word = (w: string) => n5.vocab.find((v) => v.word === w)!
    expect(word('学校').zh).toBe('same')
    expect(word('手紙').zh).toBe('false')
    expect(word('新聞').zh).toBe('false')
  })

  it('have tags for the lists: a false friend differs in meaning, a word as in Chinese at most in form', () => {
    const tags = new Map([...allKanji.values()].map((x) => [x.char, x.tags]))
    // 学生 is 學生: it differs only in form.
    expect(wordTags({ word: '学生', zh: 'same' }, tags)).toEqual(['formDiffers'])
    expect(wordTags({ word: '手紙', zh: 'false' }, tags)).toEqual(['meaningDiffers'])
    expect(wordTags({ word: '駅', zh: 'false' }, tags)).toEqual(['formDiffers', 'meaningDiffers'])
    expect(wordTags({ word: '山', zh: 'same' }, tags)).toEqual([])
    // Not the same as in Chinese: every tag of its kanji.
    expect(wordTags({ word: '働く' }, tags)).toEqual(['japanOnly'])
    expect(wordTags({ word: 'これ' }, tags)).toBeUndefined()
  })

  it('and kanji are found in the lists under every tag they have', () => {
    const row = { kind: 'kanji', tags: 'bd' } as const
    for (const g of ['form', 'meaning', 'differs', 'all'] as const) expect(groupMatches(row, g), g).toBe(true)
    for (const g of ['same', 'japan'] as const) expect(groupMatches(row, g), g).toBe(false)
    expect(groupMatches({ kind: 'kanji', tags: '' }, 'same')).toBe(true)
    expect(groupMatches({ kind: 'kanji', tags: '' }, 'differs')).toBe(false)
    expect(groupMatches({ kind: 'vocab', tags: undefined }, 'same')).toBe(false)
    expect(groupMatches({ kind: 'grammar' }, 'differs')).toBe(true)
  })
})

describe('the path of each profile', () => {
  it('is shorter for readers of Chinese at every level', () => {
    for (const l of LEVELS) {
      const c = stepCounts(pathOf(l))
      expect(c.chinese, l).toBeLessThan(c.other)
      expect(readWithProblems(pathOf(l), kanjiOf(l)), l).toEqual([])
    }
  })

  it('keeps the written path for other learners, without the readers-of-Chinese aid', () => {
    const p = readerPath(pathOf('N5'), 'other')
    const steps = p.stages.flatMap((s) => s.steps)
    expect(steps.some((s) => s.kind === 'topic' && s.topic === 'onyomi')).toBe(false)
    expect(steps.filter((s) => s.kind === 'kanji').map((s) => pathStepKey(s))).toEqual(
      Array.from({ length: 8 }, (_, i) => `kanji:${i + 1}`),
    )
  })

  it('keeps kanji steps only for the kanji that differ from Chinese, each in one step of at most 12', () => {
    for (const l of LEVELS) {
      const steps = readerPath(pathOf(l), 'chinese').stages.flatMap((s) => s.steps).filter((s) => s.kind === 'kanji')
      const taught = steps.map((s) => stepKanji(s, kanjiOf(l)).map((x) => x.char))
      for (const chars of taught) {
        expect(chars.length, l).toBeGreaterThan(0)
        expect(chars.length, l).toBeLessThanOrEqual(12)
      }
      expect(taught.flat().sort()).toEqual(kanjiOf(l).filter((x) => differs(x) && !x.extra).map((x) => x.char).sort())
      // Numbered from 1, as the path shows them.
      expect(steps.map((s) => s.set)).toEqual(steps.map((_, i) => i + 1))
    }
  })

  it('links such a step to its kanji, after the on-reading aid', () => {
    const steps = readerPath(pathOf('N5'), 'chinese').stages.flatMap((s) => s.steps)
    const aid = steps.findIndex((s) => s.kind === 'topic' && s.topic === 'onyomi')
    const at = steps.findIndex((s) => s.kind === 'kanji')
    expect(aid).toBeGreaterThan(-1)
    expect(aid).toBeLessThan(at)
    const first = steps[at]
    expect(pathStepKey(first)).toBe('kanji:1-8')
    expect(stepLink(first, 'N5')).toBe('/level/N5/kanji/1?to=8')
    expect(stepSources(first, 'N5')).toEqual(Array.from({ length: 8 }, (_, i) => `kanji:N5:${i + 1}`))
    // A step of one lesson has its plain key and still says that it is this path's step.
    expect(pathStepKey({ kind: 'kanji', lesson: 8, to: 8, read: true })).toBe('kanji:8')
    expect(stepLink({ kind: 'kanji', lesson: 8, to: 8, read: true }, 'N5')).toBe('/level/N5/kanji/8?to=8')
  })

  it('reports a step without kanji to teach, and a kanji without a step', () => {
    const path = { ...pathOf('N5'), stages: [{ ...pathOf('N5').stages[0], steps: [{ kind: 'kanji' as const, lesson: 1 }] }] }
    const x = (char: string, lesson: number, tags: KanjiTag[]) => ({ char, lesson, tags })
    // An optional kanji needs no step.
    expect(readWithProblems(path, [x('気', 1, ['formDiffers']), { ...x('竜', 2, ['formDiffers']), extra: true }])).toEqual([])
    expect(readWithProblems(path, [x('山', 1, [])])).toEqual([expect.stringContaining('no kanji that differs')])
    expect(readWithProblems(path, [x('気', 1, ['formDiffers']), x('学', 2, ['formDiffers'])])).toEqual([expect.stringContaining('学: in 0 steps')])
  })

  it('places a merged step where its last lesson was, so nothing is taught earlier', () => {
    const written = pathOf('N4').stages.flatMap((s) => s.steps)
    const zh = readerPath(pathOf('N4'), 'chinese').stages.flatMap((s) => s.steps)
    const before = (steps: typeof written, key: string) => steps.slice(0, steps.findIndex((s) => pathStepKey(s) === key)).map(pathStepKey)
    for (const s of zh)
      if (s.kind === 'kanji') {
        // The steps before it on this path are the steps before its last lesson on the written path, less the
        // kanji lessons merged later and the kanji steps of other merges.
        const other = before(written, `kanji:${s.to}`).filter((x) => !x.startsWith('kanji:'))
        expect(before(zh, pathStepKey(s)).filter((x) => !x.startsWith('kanji:'))).toEqual(other)
      }
  })

  it('applies the merged runs of content/path/reader.json', () => {
    const runs = read('content/path/reader.json') as Record<Level, number[][]>
    for (const l of LEVELS) {
      for (const run of runs[l]) expect(run, l).toEqual(Array.from({ length: run.length }, (_, i) => run[0] + i))
      expect(applyReaderRuns(PathFileSchema.parse(read(`content/path/${l.toLowerCase()}.json`)), runs[l])).toEqual(pathOf(l))
    }
  })
})

describe('kanji that no word in the app uses', () => {
  const inWords = wordChars()
  it('are exactly the optional ones, in lessons after all the others', () => {
    for (const l of LEVELS) {
      const last = mainLessons(kanjiOf(l))
      for (const x of kanjiOf(l)) {
        expect(!!x.extra, x.char).toBe(!inWords.has(x.char))
        expect(x.lesson > last, x.char).toBe(!!x.extra)
      }
    }
    expect(kanjiOf('N1').filter((x) => x.extra)).toHaveLength(484)
    expect(kanjiOf('N1').find((x) => x.char === '藤')!.extra).toBe(true)
  })

  it('are in no step of either path, so a level is finished without them', () => {
    for (const l of LEVELS) {
      const extra = new Set(kanjiOf(l).filter((x) => x.extra).map((x) => x.char))
      for (const reader of ['other', 'chinese'] as const) {
        const taught = readerPath(pathOf(l), reader).stages.flatMap((s) => s.steps).flatMap((s) => (s.kind === 'kanji' ? stepKanji(s, kanjiOf(l)) : []))
        expect(taught.filter((x) => extra.has(x.char)), `${l} ${reader}`).toEqual([])
        if (reader === 'other') expect(taught).toHaveLength(kanjiOf(l).length - extra.size)
      }
    }
  })

  it('go to the end in the order they were in, ten to a lesson', () => {
    const kanji = [...'山藤川浩'].map((char) => ({ char }))
    expect(kanjiLayout(kanji, new Set('山川')).map((x) => [x.kanji.char, x.lesson, !!x.extra])).toEqual([['山', 1, false], ['川', 1, false], ['藤', 2, true], ['浩', 2, true]])
  })

  it('a kanji keeps its lesson when its only word goes to the 舊詞 list (瀬 of 瀬戸物)', () => {
    const vocab = LEVELS.flatMap((l) => read(`src/data/vocab/${l.toLowerCase()}.json`) as { word: string }[])
    expect(vocab.filter((v) => v.word.includes('瀬'))).toEqual([])
    expect(wordChars().has('瀬')).toBe(true)
    expect(kanjiOf('N1').find((k) => k.char === '瀬')?.extra).toBeUndefined()
  })

  it('a kanji that a new word brings in closes the last lesson, so no other kanji changes its lesson', () => {
    const kanji = [...'准山川'].map((char) => ({ char }))
    expect(kanjiLayout(kanji, new Set('准山川')).map((x) => x.kanji.char)).toEqual(['山', '川', '准'])
    expect(kanjiOf('N1').filter((k) => !k.extra).at(-1)?.char).toBe('准')
  })
})

describe('saves from before the kanji lessons were renumbered', () => {
  /** The old lessons: ten kanji each, in the order of the notes. */
  const oldLesson = (l: Level) => {
    const notes = (read(`content/kanji/${l.toLowerCase()}/notes.json`) as { kanji: { char: string }[] }).kanji
    const count = Math.round(notes.length / 10)
    return new Map(notes.map((x, i) => [x.char, Math.min(Math.floor(i / 10) + 1, count)]))
  }
  it('the table names the old lessons of each new one', () => {
    for (const l of LEVELS) {
      const old = oldLesson(l)
      for (let n = 1; n <= Math.max(...kanjiOf(l).map((x) => x.lesson)); n++) {
        const from = [...new Set(kanjiOf(l).filter((x) => x.lesson === n).map((x) => old.get(x.char)!))].sort((a, b) => a - b)
        expect(KANJI_LESSON_MOVES[l]?.[n - 1] ?? [n], `${l} ${n}`).toEqual(from)
      }
    }
    // Every review of the N1 path has its place in the table.
    expect(REVIEW_MOVES.N1).toHaveLength(pathOf('N1').stages.flatMap((s) => s.steps).filter((s) => s.kind === 'review').length)
  })

  it('a lesson is skipped, and a review done, only when all it was made from was', () => {
    const save = {
      skipped: { 'N1:kanji:1': 3, 'N1:kanji:4': 1, 'N1:kanji:5': 2, 'N1:kanji:122': 8, 'N1:kanji:123': 9, 'N5:kanji:8': 4, 'N1:vocab:7': 5 },
      speed: { 'N1:kanji:4': 30, 'N1:kanji:5': 20, 'N1:vocab:1': 9 },
      done: { 'review:N1:1': { at: 1, score: 90 }, 'review:N1:4': { at: 2, score: 80 }, 'review:N1:5': { at: 3, score: 60 }, 'review:N1:34': { at: 4 }, 'review:N2:7': { at: 5 } },
    }
    const out = migrateProgress(save, 4)
    // New lesson 4 is old 4 and 5; the last optional lesson is from old 122 and 123.
    const last = KANJI_LESSON_MOVES.N1.length
    expect(KANJI_LESSON_MOVES.N1[last - 1]).toEqual([122, 123])
    expect(KANJI_LESSON_MOVES.N1[3]).toEqual([4, 5])
    expect(out.skipped).toEqual({ 'N1:kanji:1': 3, 'N1:kanji:4': 2, [`N1:kanji:${last}`]: 9, 'N5:kanji:8': 4, 'N1:vocab:7': 5 })
    expect(out.speed).toEqual({ 'N1:kanji:4': 20, 'N1:vocab:1': 9 })
    // (Both levels wait for the places of their chapters: tests/moved-path.test.ts.)
    expect(out.done).toEqual({ 'moved-path:6:N5': { at: 0 }, 'moved-path:6:N2': { at: 0 }, 'moved-path:6:N1': { at: 0 }, 'review:N1:1': { at: 1, score: 90 }, 'review:N1:4': { at: 3, score: 60 }, [`review:N1:${REVIEW_MOVES.N1.length}`]: { at: 4 }, 'review:N2:7': { at: 5 } })
    expect(migrateProgress(save, 10)).toBe(save)
  })

  it('an N1 path that was finished stays finished', () => {
    const steps = pathOf('N1').stages.flatMap((s) => s.steps)
    const all = Object.fromEntries([...Array.from({ length: 123 }, (_, i) => `N1:kanji:${i + 1}`), ...Array.from({ length: 34 }, (_, i) => `N1:review:${i + 1}`)].map((key) => [key, 1]))
    const { skipped } = migrateProgress({ skipped: all, done: {} }, 4)
    for (const s of steps) if (s.kind === 'kanji' || s.kind === 'review') for (const key of skipKeys('N1', s)) expect(skipped, key).toHaveProperty([key])
  })

  it('a backup is converted on import, and a saved quiz asks the same kanji', () => {
    const progress = { cards: {}, mistakes: {}, days: {}, checkpoints: {}, unlocked: [], conj: {}, done: {}, skipped: { 'N1:kanji:4': 1, 'N1:kanji:5': 1 } }
    const file = (version: number) => parseExport(JSON.stringify({ app: 'jlpt-study', version, exportedAt: 'x', progress }))!.progress.skipped
    expect(file(4)).toEqual({ 'N1:kanji:4': 1 })
    expect(file(5)).toEqual(progress.skipped)
    const config = { sources: ['kanji:N1:30', 'kanji:N5:2', 'topic:N5:numbers'], types: ['topic'], count: 20, order: 'mixed', mode: 'practice' }
    const quiz = (version: number) => migrateQuizzes({ presets: [{ id: 'a', name: 'A', config, at: 1 }], recent: [] }, version).presets[0].config.sources
    const old = oldLesson('N1')
    const lessons = [...new Set(kanjiOf('N1').filter((x) => old.get(x.char) === 30).map((x) => x.lesson))].sort((a, b) => a - b)
    expect(quiz(2)).toEqual([...lessons.map((n) => `kanji:N1:${n}`), 'kanji:N5:2', 'topic:N5:numbers'])
    expect(quiz(3)).toEqual(config.sources)
  })
})

describe('kanji in the vocabulary lessons of readers of Chinese', () => {
  const folded = foldedLevels()
  const all = [...folded].flatMap(([level, f]) => Object.entries(f).flatMap(([lesson, ks]) => ks.map((x) => ({ level, lesson: Number(lesson), ...x }))))

  it('are all the kanji of words that are the same as in Chinese, each once', () => {
    // 賦 and 汽 keep their kanji lesson, but the only word written with them went to the 舊詞 list: no word brings them here.
    const inWords = new Set(LEVELS.flatMap((l) => levelFiles(l).vocab.flatMap((v) => [...v.word])))
    expect(all.map((x) => x.char).sort()).toEqual([...allKanji.values()].filter((x) => !differs(x) && !x.extra && inWords.has(x.char)).map((x) => x.char).sort())
  })

  it('come where a word first uses them, with that word', () => {
    const words = new Map(LEVELS.flatMap((l) => levelFiles(l).vocab.map((v) => [v.id, v] as const)))
    const order = LEVELS.flatMap((l) => pathOf(l).stages.flatMap((s) => s.steps).flatMap((s) => (s.kind === 'vocab' ? [`${l}:${s.lesson}`] : [])))
    const firstUse = new Map<string, number>()
    for (const v of words.values()) for (const c of v.word) firstUse.set(c, Math.min(firstUse.get(c) ?? Infinity, order.indexOf(`${v.level}:${v.lesson}`)))
    for (const x of all) {
      expect(words.get(x.word)!.word).toContain(x.char)
      expect(order.indexOf(`${x.level}:${x.lesson}`), x.char).toBe(firstUse.get(x.char))
    }
  })

  it('follow the order of the path, and leave out the kanji without a word', () => {
    const of = (level: Level, lessons: number[], words: [number, string][], chars: string): FoldSource => ({
      level,
      lessons,
      vocab: words.map(([lesson, word], i) => ({ id: `${level}-${i}`, lesson, word })),
      kanji: [...chars].map((char) => ({ id: char, char, on: [], kun: [], tags: char === '気' ? ['formDiffers'] : [] })),
    })
    const out = foldKanji([of('N5', [2, 1], [[1, '山'], [2, '山川'], [2, '気']], '川気'), of('N4', [1, 2], [], '山藤浩')])
    const lesson = (level: Level, n: number) => (out.get(level)![n] ?? []).map((x) => [x.char, x.word])
    // Lesson 2 comes first on this path; 山 is an N4 kanji, met in an N5 word. 気 differs, so it has its own step.
    expect(lesson('N5', 2)).toEqual([['山', 'N5-1'], ['川', 'N5-1']])
    expect(lesson('N5', 1)).toEqual([])
    expect(out.get('N4')).toEqual({})
  })

  it('get a typed reading question in the lesson, new ones first', () => {
    const lesson = 6
    const items = n5.vocab.filter((v) => v.lesson === lesson)
    const here = folded.get('N5')![lesson]
    expect(here.length).toBeGreaterThan(FOLDED_MAX)
    const own = here.filter((x) => x.id.startsWith('n5-'))
    // Cards only for this level's kanji; another level's counts for its word, so a review need not load that level.
    const all = vocabCandidates(items, { reader: 'chinese', folded: here }, mulberry32(1)).filter((c) => c.group === 'typedKanji')
    expect(all).toHaveLength(here.length)
    for (const c of all) expect(c.q.itemIds[0]).toMatch(/^n5-/)
    expect(all.filter((c) => /-k-/.test(c.q.itemIds[0]))).toHaveLength(own.length)
    // One in every round: a learned one only when there is no other.
    const learned = new Set(here.slice(1).map((x) => x.id))
    let left = 0
    for (let seed = 1; seed <= 20; seed++) {
      const qs = buildVocabPractice(items, { reader: 'chinese', folded: here, known: learned }, mulberry32(seed)).filter((q) => q.key?.startsWith('kt:'))
      expect(qs).toHaveLength(FOLDED_MAX)
      if (qs[0].kind === 'type' && qs[0].word === here[0].char) left++
    }
    expect(left).toBeGreaterThan(20 / here.length)
    const plain = buildVocabPractice(items, { reader: 'chinese' }, mulberry32(4))
    const withKanji = buildVocabPractice(items, { reader: 'chinese', folded: here }, mulberry32(4))
    const typed = (qs: { key?: string }[]) => qs.filter((q) => q.key?.startsWith('kt:')).length
    expect(typed(plain)).toBe(0)
    expect(typed(withKanji)).toBe(FOLDED_MAX)
  })

  it('keep a session at 10 to 15 questions', () => {
    for (const size of [undefined, 10, 15])
      for (let seed = 1; seed <= 20; seed++) {
        const qs = buildVocabPractice(n5.vocab.filter((v) => v.lesson === 6), { reader: 'chinese', folded: folded.get('N5')![6], size }, mulberry32(seed))
        expect(qs.length, `${size} ${seed}`).toBeGreaterThanOrEqual(10)
        expect(qs.length, `${size} ${seed}`).toBeLessThanOrEqual(15)
      }
  })
})

describe('progress on both paths', () => {
  const kanji = kanjiOf('N5')
  const input = (over: Partial<PathInput> = {}): PathInput => ({
    level: 'N5',
    vocab: n5.vocab,
    grammar: n5.grammar,
    kanji,
    reading: null,
    listening: [],
    cards: {},
    done: {},
    checkpointPassed: false,
    ...over,
  })
  const learned = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, { ...newCard(0), reps: 1 }]))
  const merged = readerPath(pathOf('N5'), 'chinese')
    .stages.flatMap((s) => s.steps)
    .find((s) => s.kind === 'kanji')!

  it('a merged step is done when its kanji that differ are learned; the lessons on the other path need the rest too', () => {
    const lessons = merged.kind === 'kanji' ? kanjiLessons(merged) : []
    const own = kanji.filter((x) => lessons.includes(x.lesson))
    const some = learned(own.filter(differs).map((x) => x.id))
    expect(stepState(merged, input({ cards: some })).complete).toBe(true)
    expect(stepState({ kind: 'kanji', lesson: 1 }, input({ cards: some })).complete).toBe(false)
    const cards = learned(own.map((x) => x.id))
    expect(stepState(merged, input({ cards })).complete).toBe(true)
    for (const lesson of lessons) expect(stepState({ kind: 'kanji', lesson }, input({ cards })).complete).toBe(true)
    // One lesson learned is not the whole step.
    const one = learned(kanji.filter((x) => x.lesson === lessons[0]).map((x) => x.id))
    expect(stepState(merged, input({ cards: one })).complete).toBe(false)
  })

  it('skipping a merged step skips each of its lessons, so switching profile keeps the skips', () => {
    const keys = skipKeys('N5', merged)
    expect(keys).toEqual(kanjiLessons(merged as Extract<typeof merged, { kind: 'kanji' }>).map((l) => `N5:kanji:${l}`))
    const skipped = Object.fromEntries(keys.map((key) => [key, 1]))
    expect(stepState(merged, input({ skipped })).skipped).toBe(true)
    expect(stepState({ kind: 'kanji', lesson: 1 }, input({ skipped })).skipped).toBe(true)
    // A lesson skipped on the other path alone does not skip the merged step.
    expect(stepState(merged, input({ skipped: { 'N5:kanji:1': 1 } })).skipped).toBe(false)
  })

  it('finishing a step of readers of Chinese forgets a skip only where the whole lesson is learned', () => {
    const path = readerPath(pathOf('N5'), 'chinese')
    const skipped = Object.fromEntries(skipKeys('N5', merged).map((key) => [key, 1]))
    const differing = learned(kanji.filter(differs).map((x) => x.id))
    // Lesson 1 would be unfinished on the other path, so its skip stays.
    expect(finishedSkips(path, input({ skipped, cards: differing }))).not.toContain('N5:kanji:1')
    expect(finishedSkips(path, input({ skipped, cards: learned(kanji.map((x) => x.id)) })).sort()).toEqual(Object.keys(skipped).sort())
  })
})

describe('kanji drills of each profile', () => {
  const N5 = levelFiles('N5')
  const vocab = new Map<string, VocabItem>(N5.vocab.map((v) => [v.id, v]))
  const lesson = N5.kanji.filter((x) => x.lesson === 1)
  const same = lesson.filter((x) => !differs(x))
  const types = (qs: { kind: string }[]) => new Set(qs.map((q) => practiceType(q as Parameters<typeof practiceType>[0])))

  it('ask a reader of Chinese only readings of a kanji the same as in Chinese', () => {
    expect(same.length).toBeGreaterThan(3)
    for (let seed = 1; seed <= 20; seed++) {
      const practice = buildKanjiPractice(same, vocab, { strokes: N5.strokes }, mulberry32(seed))
      expect(types(practice).has('kanji')).toBe(true)
      // How a word with it is read, one of its own readings, and the pairs at the end.
      const zh = buildKanjiPractice(same, vocab, { strokes: N5.strokes, reader: 'chinese' }, mulberry32(seed))
      for (const q of zh) expect(q.kind === 'memory' || practiceType(q) === 'kanjiReading' || (q.kind === 'mc' && q.variant === 'kanjiOwnReading'), `seed ${seed} ${q.qid}`).toBe(true)
    }
  })

  it('still ask other learners meanings and handwriting', () => {
    const practice = buildKanjiPractice(lesson, vocab, { strokes: N5.strokes }, mulberry32(3))
    expect(practice.some((q) => q.kind === 'mc' && q.variant === 'kanjiMeaning')).toBe(true)
    expect(practice.some((q) => q.kind === 'write')).toBe(true)
  })

  it('let a reader of Chinese write a kanji of another form, and ask no meaning of it', () => {
    const form = N5.kanji.filter((x) => x.tags.join() === 'formDiffers')
    let wrote = false
    for (let seed = 1; seed <= 20; seed++) {
      const qs = buildKanjiPractice(form, vocab, { strokes: N5.strokes, reader: 'chinese' }, mulberry32(seed))
      expect(qs.some((q) => q.kind === 'mc' && q.variant === 'kanjiMeaning')).toBe(false)
      wrote ||= qs.some((q) => q.kind === 'write')
    }
    expect(wrote).toBe(true)
  })

  it('give the full drill to a kanji that is Japan-only or means something else', () => {
    const N4 = levelFiles('N4')
    const meaning = N4.kanji.filter((x) => x.tags.includes('meaningDiffers'))
    const vocab = new Map<string, VocabItem>([...N5.vocab, ...N4.vocab].map((v) => [v.id, v]))
    expect(meaningKnown(meaning[0], 'chinese')).toBe(false)
    const qs = buildKanjiPractice(meaning, vocab, { reader: 'chinese' }, mulberry32(5))
    expect(qs.some((q) => q.kind === 'mc' && q.variant === 'kanjiMeaning')).toBe(true)
  })

  it('review a known kanji by its reading', () => {
    const x = same[0]
    for (let seed = 1; seed <= 30; seed++) {
      const q = kanjiQuestionForId(x, vocab, mulberry32(seed), 'chinese')!
      expect(practiceType(q), `seed ${seed}`).toBe('kanjiReading')
    }
  })

  it('accept any reading typed, with or without the okurigana', () => {
    const one = k('四')
    expect(readingsOnly(one, 'chinese')).toBe(true)
    expect(readingsOnly(one, 'other')).toBe(false)
    const q = kanjiTypedReadingQuestion(one) as TypeQuestion
    expect(practiceType(q)).toBe('kanjiReading')
    for (const typed of ['し', 'シ', 'よん', 'よ', 'よっつ', 'shi']) expect(checkTyped(q, typed), typed).toBe(true)
    expect(checkTyped(q, 'に')).toBe(false)
    const eat = k('食') as Kanji
    expect(checkTyped(kanjiTypedReadingQuestion(eat) as TypeQuestion, 'たべる')).toBe(true)
  })
})

describe('word drills of each profile', () => {
  const same = n5.vocab.filter((v) => v.zh === 'same').slice(0, 20)
  it('ask a reader of Chinese readings, not meanings, of words that mean what they mean in Chinese', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const qs = buildVocabPractice(same, { reader: 'chinese' }, mulberry32(seed))
      const kinds = qs.filter((q) => q.kind !== 'match' && q.kind !== 'memory').map((q) => practiceType(q))
      expect(kinds.filter((t) => t === 'meaning' || t === 'flash'), `seed ${seed}`).toEqual([])
      const other = buildVocabPractice(same, {}, mulberry32(seed)).map((q) => practiceType(q))
      expect(other.length).toBe(qs.length)
    }
    const all = Array.from({ length: 10 }, (_, s) => buildVocabPractice(same, {}, mulberry32(s + 1)).map((q) => practiceType(q))).flat()
    expect(all).toContain('meaning')
  })
})

describe('the steps beside a step', () => {
  it('are the ones before and after it on the learner’s path, whatever kind they are: every step has both but the first and the last', () => {
    for (const level of LEVELS)
      for (const reader of ['chinese', 'other'] as const) {
        const path = readerPath(pathOf(level), reader)
        const steps = path.stages.flatMap((s) => s.steps)
        steps.forEach((step, i) => {
          const beside = besideStep(path, pathStepKey(step))
          expect(beside, `${level} ${reader} ${pathStepKey(step)}`).toEqual({ prev: steps[i - 1], next: steps[i + 1] })
          expect(!!beside!.prev && !!beside!.next, `${level} ${reader} ${pathStepKey(step)}`).toBe(i > 0 && i < steps.length - 1)
        })
        // They cross from kind to kind.
        expect(steps.some((s, i) => i > 0 && s.kind !== steps[i - 1].kind)).toBe(true)
      }
  })

  it('the one N5 kanji step of readers of Chinese has both', () => {
    const path = readerPath(pathOf('N5'), 'chinese')
    const kanji = path.stages.flatMap((s) => s.steps).filter((s) => s.kind === 'kanji')
    expect(kanji).toHaveLength(1)
    const beside = besideStep(path, pathStepKey(kanji[0]))!
    expect(beside.prev && beside.next).toBeTruthy()
  })

  it('a page that is not on the path has none', () => {
    const path = readerPath(pathOf('N5'), 'chinese')
    expect(besideStep(path, 'kanji:99')).toBeUndefined()
    expect(besideStep(path, 'conjugation')).toBeUndefined()
  })
})

describe('the setting', () => {
  it('is "other" for saves from before it existed, and travels in a backup', () => {
    expect(DEFAULT_SETTINGS.reader).toBe('other')
    expect(mergeSaved({ lang: 'zh-Hant', showBoth: false }, DEFAULT_SETTINGS).reader).toBe('other')
    expect(mergeSaved({ reader: 'chinese' }, DEFAULT_SETTINGS).reader).toBe('chinese')
    expect(mergeSaved({ reader: 'nonsense' }, DEFAULT_SETTINGS).reader).toBe('other')
    const settings = pickSettings({ ...DEFAULT_SETTINGS, reader: 'chinese' })
    expect(settings.reader).toBe('chinese')
    const progress = { cards: {}, mistakes: {}, days: {}, checkpoints: {}, unlocked: [], conj: {}, done: {}, skipped: {} }
    const file = parseExport(JSON.stringify(buildExport(progress as never, settings)))
    expect(file?.settings?.reader).toBe('chinese')
  })
})
