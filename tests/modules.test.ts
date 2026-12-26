/** Tests for the modules added with the full-syllabus build: kana, kanji, topics, reading, listening, mock exam, study path. */
import { readerPath } from '../src/lib/readerPath.ts'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  CheckpointDataSchema,
  GuideSchema,
  KanjiFileSchema,
  ListeningFileSchema,
  PathFileSchema,
  ReadingFileSchema,
  SPOKEN_OPTIONS,
  TopicFileSchema,
  type GrammarPoint,
  type Kanji,
  type Level,
  type VocabItem,
} from '../src/data/schema.ts'
import { checkpointProblems, usageStems } from '../scripts/lib/checks.ts'
import { buildExport, parseExport } from '../src/lib/backup.ts'
import { usageQuestion } from '../src/lib/checkpoint.ts'
import { checkReading } from '../src/lib/kana.ts'
import { KANA_TABLES, inScript, kanaCount, kanaList } from '../src/lib/kanaChart.ts'
import { SKIP_TEST_SIZE, buildKanaSession, buildKanaSkipTest, soundOf } from '../src/lib/kanaDrill.ts'
import { kanjiFillQuestion, kanjiMeaning, kanjiMeaningQuestion } from '../src/lib/kanjiDrill.ts'
import { buildKanjiPractice } from '../src/lib/kanjiPractice.ts'
import { ITEM_SKILL, buildMock, mockSupply, scoreMock, scoringSectionOf, testSectionOf } from '../src/lib/mock.ts'
import { doneKey, nextStep, pathStepKey, pathTotals, stepLink, stepProgress, type PathInput } from '../src/lib/path.ts'
import { clozeMark, clozeQuestions, listeningQuestion, passageQuestions, transcript } from '../src/lib/reading.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { buildTopicSession, quizQuestion, quizRefs } from '../src/lib/topicDrill.ts'
import type { ChoiceQuestion, McQuestion } from '../src/lib/types.ts'
import { DEFAULT_SETTINGS } from '../src/store/settings.ts'
import { n5, txt, withCheckedGrammar, withCheckedKanji, withCheckedVocab } from './helpers.ts'

const read = (path: string): unknown => JSON.parse(readFileSync(fileURLToPath(new URL(`../src/data/${path}`, import.meta.url)), 'utf8'))

const kanjiFile = KanjiFileSchema.parse(read('kanji/n5.json'))
const reading = ReadingFileSchema.parse(read('reading/n5.json'))
const listening = ListeningFileSchema.parse(read('listening/n5.json')).items
const guide = GuideSchema.parse(read('guide.json'))
// The path as a learner who does not read Chinese sees it (lib/readerPath.ts).
const path = readerPath(PathFileSchema.parse(read('path/n5.json')), 'other')
const topicDir = fileURLToPath(new URL('../src/data/topics/', import.meta.url))
const topics = readdirSync(topicDir).map((f) => TopicFileSchema.parse(read(`topics/${f}`)))
const vocabById = new Map<string, VocabItem>(n5.vocab.map((v) => [v.id, v]))
const guideN5 = guide.levels.find((l) => l.level === 'N5')!

describe('kana charts', () => {
  it('has every kana of both scripts', () => {
    expect(kanaCount()).toBe(234)
    expect(kanaList('hiragana', ['seion'])).toHaveLength(46)
    expect(kanaList('katakana', ['seion'])).toHaveLength(46)
    expect(kanaList('hiragana', ['yoon'])).toHaveLength(33)
  })

  it('derives katakana and keeps the loanword combinations katakana-only', () => {
    const seion = KANA_TABLES.find((t) => t.group === 'seion')!
    expect(inScript(seion.rows[1].cells[0]!, 'katakana')).toBe('カ')
    expect(kanaList('hiragana', ['extended'])).toHaveLength(0)
    expect(kanaList('katakana', ['extended']).map((e) => e.char)).toContain('ティ')
  })

  it('を and ん accept the other common spellings', () => {
    const wo = kanaList('hiragana').find((e) => e.char === 'を')!
    expect(soundOf(wo)).toBe('o')
    expect(checkReading('o', wo.char, [wo.romaji, ...(wo.accept ?? [])])).toBe(true)
    expect(checkReading('wo', wo.char, [wo.romaji, ...(wo.accept ?? [])])).toBe(true)
  })
})

describe('kana drills', () => {
  it('reading questions have the right romaji and no same-sounding distractors', () => {
    const qs = buildKanaSession({ scripts: ['hiragana', 'katakana'], groups: ['seion', 'dakuon'], mode: 'read', size: 40 }, mulberry32(1))
    expect(qs).toHaveLength(40)
    const all = [...kanaList('hiragana'), ...kanaList('katakana')]
    for (const q of qs as McQuestion[]) {
      const char = txt(q.prompt!)
      const entry = all.find((e) => e.char === char)!
      expect(txt(q.options[q.answer]).split(' / ')[0]).toBe(entry.romaji)
      const sounds = q.options.map((o) => txt(o).split(' / ')[0])
      expect(new Set(sounds).size).toBe(4)
      expect(q.itemIds).toEqual([])
    }
  })

  it('typing questions accept the romaji', () => {
    const qs = buildKanaSession({ scripts: ['katakana'], groups: ['seion', 'dakuon', 'yoon'], mode: 'type', size: 60 }, mulberry32(2))
    for (const q of qs) {
      expect(q.kind).toBe('type')
      if (q.kind !== 'type') continue
      expect(q.input).toBe('romaji')
      expect(checkReading(q.accept![0], q.reading, q.accept)).toBe(true)
    }
    const di = buildKanaSession({ scripts: ['hiragana'], groups: ['dakuon'], mode: 'type', size: 20 }, mulberry32(3)).find(
      (q) => q.kind === 'type' && q.word === 'ぢ',
    )
    if (di?.kind === 'type') expect(checkReading('ji', di.reading, di.accept)).toBe(true)
  })

  it('the skip test has both scripts', () => {
    const qs = buildKanaSkipTest(mulberry32(4))
    expect(qs).toHaveLength(SKIP_TEST_SIZE)
    const chars = qs.flatMap((q) => [q.prompt, ...q.options].map((t) => (t ? txt(t) : '')))
    expect(chars.some((c) => /[ぁ-ゖ]/.test(c))).toBe(true)
    expect(chars.some((c) => /[ァ-ヺ]/.test(c))).toBe(true)
  })
})

describe('kanji drills', () => {
  const pool = withCheckedKanji(kanjiFile.kanji, 'N5')

  it('every kanji has a meaning question with its own meaning as the answer', () => {
    for (const k of pool) {
      const q = kanjiMeaningQuestion(k, mulberry32(k.strokes))!
      expect(q).toBeDefined()
      expect(txt(q.options[q.answer])).toBe(`${kanjiMeaning(k).en} / ${kanjiMeaning(k).zhHant}`)
      expect(q.itemIds).toEqual([k.id])
    }
  })

  it('compound questions never offer a kanji that makes another real word', () => {
    const words = new Set(n5.vocab.map((v) => v.word))
    let made = 0
    for (const k of pool) {
      const q = kanjiFillQuestion(k, vocabById, mulberry32(9))
      if (!q) continue
      made++
      const masked = q.prompt!.t === 'ja' ? q.prompt!.furi.slice(1, q.prompt!.furi.indexOf('|')) : ''
      expect(masked).toContain('〇')
      q.options.forEach((o, i) => {
        const word = masked.replace('〇', txt(o))
        if (i === q.answer) expect(words.has(word)).toBe(true)
        else expect(words.has(word)).toBe(false)
      })
    }
    expect(made).toBeGreaterThan(40)
  })

  it('a lesson session covers every kanji of the lesson', () => {
    const lesson = pool.filter((k) => k.lesson === 1)
    const qs = buildKanjiPractice(lesson, vocabById, {}, mulberry32(5))
    const covered = new Set(qs.filter((q) => q.kind !== 'memory').flatMap((q) => q.itemIds))
    for (const k of lesson) expect(covered.has(k.id)).toBe(true)
  })

  it('kanji data lists compounds that contain the kanji', () => {
    for (const k of pool as Kanji[]) for (const id of k.compounds) expect(vocabById.get(id)?.word).toContain(k.char)
  })
})

describe('topic drills', () => {
  it('has every N5 topic page with questions', () => {
    // One of them is the Mandarin → on'yomi aid of readers of Chinese.
    expect(topics.filter((t) => t.levels.some((l) => l.level === 'N5')).length).toBe(32)
  })

  it('shuffled options keep the authored answer', () => {
    for (const file of topics) {
      for (const ref of quizRefs(file)) {
        const q = quizQuestion(ref, mulberry32(ref.quiz.id.length))
        const authored = ref.quiz.options[ref.quiz.answer]
        const expected = typeof authored === 'string' ? txt({ t: 'ja', furi: authored }) : `${authored.en} / ${authored.zhHant}`
        expect(txt(q.options[q.answer])).toBe(expected)
        expect(q.itemIds).toEqual([ref.quiz.id])
      }
    }
  })

  it('a session asks every question of the level once', () => {
    const particles = topics.find((t) => t.id === 'particles')!
    const qs = buildTopicSession(particles, 'N5', mulberry32(6))
    expect(qs).toHaveLength(quizRefs(particles, 'N5').length)
    expect(new Set(qs.map((q) => q.qid)).size).toBe(qs.length)
  })
})

describe('reading and listening', () => {
  it('numbers cloze blanks with full-width digits', () => {
    expect(clozeMark(1)).toBe('（１）')
    expect(clozeMark(12)).toBe('（１２）')
  })

  it('passage questions keep the answer when options are shuffled', () => {
    for (const p of reading.passages) {
      const qs = passageQuestions(p, mulberry32(7))
      qs.forEach((q, i) => expect(txt(q.options[q.answer])).toBe(txt({ t: 'ja', furi: p.questions[i].options[p.questions[i].answer] })))
      expect(qs[0].passage?.id).toBe(p.id)
    }
    for (const c of reading.cloze) {
      const qs = clozeQuestions(c, mulberry32(8))
      expect(qs).toHaveLength(c.blanks.length)
      expect(c.text.join('')).toContain(clozeMark(c.blanks.length))
    }
  })

  it('listening questions keep the authored order and mark spoken choices', () => {
    for (const it of listening) {
      const q = listeningQuestion(it)
      expect(q.answer).toBe(it.answer)
      expect(q.clip?.spokenOptions).toBe(SPOKEN_OPTIONS.includes(it.format))
      const lines = transcript(it)
      if (it.question) expect(lines.filter((l) => l.ja === it.question)).toHaveLength(2)
      if (q.clip?.spokenOptions) expect(lines.length).toBe(it.script.length + it.options.length + (it.setup ? 1 : 0) + (it.question ? 2 : 0))
    }
  })

  it('asks a summary (概要理解) question only after the talk', () => {
    const base = listening.find((it) => it.format === 'task' && it.question)!
    const it = { ...base, format: 'summary' as const }
    const lines = transcript(it)
    const at = lines.findIndex((l) => l.ja === it.question)
    expect(lines.filter((l) => l.ja === it.question)).toHaveLength(1)
    expect(at).toBe((it.setup ? 1 : 0) + it.script.length)
    expect(lines.slice(at + 1).map((l) => l.ja)).toEqual(it.options.map((o, i) => `${i + 1}. ${o}`))
  })
})

describe('mock exam', () => {
  const content = { ...n5, reading, listening }

  it('puts each item type in the right section for each level', () => {
    expect(testSectionOf('N5', 'kanjiReading')).toBe('vocab')
    expect(testSectionOf('N5', 'readShort')).toBe('grammarReading')
    expect(testSectionOf('N1', 'grammarForm')).toBe('languageReading')
    expect(scoringSectionOf('N4', 'readInfo')).toBe('languageReading')
    expect(scoringSectionOf('N3', 'readInfo')).toBe('reading')
    expect(scoringSectionOf('N2', 'context')).toBe('language')
    expect(ITEM_SKILL.listenQuick).toBe('listening')
  })

  it('the N5 content can supply every item type of the N5 test', () => {
    const supply = mockSupply(content)
    for (const [t, n] of Object.entries(guideN5.mock)) expect(supply[t as keyof typeof supply], t).toBeGreaterThanOrEqual(n!)
  })

  it('builds the three timed N5 sections with the planned questions', () => {
    const sections = buildMock(content, guideN5, mulberry32(2))
    expect(sections.map((s) => [s.id, s.minutes])).toEqual([
      ['vocab', 20],
      ['grammarReading', 40],
      ['listening', 30],
    ])
    for (const s of sections) {
      for (const p of s.parts) {
        expect(testSectionOf('N5', p.itemType)).toBe(s.id)
        if (!p.itemType.startsWith('read') && p.itemType !== 'textGrammar') expect(p.questions).toHaveLength(guideN5.mock[p.itemType]!)
      }
    }
    const qids = sections.flatMap((s) => s.parts.flatMap((p) => p.questions.map((q) => q.qid)))
    expect(new Set(qids).size).toBe(qids.length)
  })

  it('scores each scoring section and applies the sectional pass marks', () => {
    const questions: ChoiceQuestion[] = buildMock(content, guideN5, mulberry32(3)).flatMap((s) => s.parts.flatMap((p) => p.questions))
    const right = new Map(questions.map((q) => [q.qid, q.answer]))
    const all = scoreMock('N5', guideN5, questions, right)
    expect(all.total).toEqual({ score: 180, max: 180, pass: 80 })
    expect(all.passed).toBe(true)

    // Everything right except listening: the total passes but the listening section does not.
    const noListening = new Map(questions.map((q) => [q.qid, q.itemType?.startsWith('listen') ? null : q.answer]))
    const s = scoreMock('N5', guideN5, questions, noListening)
    expect(s.sections.find((x) => x.id === 'languageReading')?.score).toBe(120)
    expect(s.sections.find((x) => x.id === 'listening')?.passed).toBe(false)
    expect(s.total.score).toBeGreaterThanOrEqual(80)
    expect(s.passed).toBe(false)
  })
})

describe('study path', () => {
  const input = (over: Partial<PathInput> = {}): PathInput => ({
    level: 'N5',
    vocab: n5.vocab,
    grammar: n5.grammar,
    kanji: kanjiFile.kanji,
    reading,
    listening,
    cards: {},
    done: {},
    checkpointPassed: false,
    ...over,
  })

  it('starts with kana and moves on when the kana test is passed', () => {
    expect(nextStep(path, input())).toEqual({ stage: 0, step: 0, index: 0 })
    const after = nextStep(path, input({ done: { [doneKey.kana()]: { at: 1 } } }))!
    expect(pathStepKey(path.stages[after.stage].steps[after.step])).toBe('topic:pronunciation')
  })

  it('a vocabulary lesson is done at 80% learned', () => {
    const step = { kind: 'vocab', lesson: 1 } as const
    const ids = n5.vocab.filter((v) => v.lesson === 1).map((v) => v.id)
    const learned = { ef: 2.5, iv: 30, reps: 4, due: 99999, lapses: 0 }
    const most = Object.fromEntries(ids.slice(0, Math.ceil(ids.length * 0.8)).map((id) => [id, learned]))
    expect(stepProgress(step, input()).complete).toBe(false)
    expect(stepProgress(step, input({ cards: most })).complete).toBe(true)
  })

  it('reading and listening steps need every item done', () => {
    const step = { kind: 'listening', format: 'quick' } as const
    const ids = listening.filter((i) => i.format === 'quick').map((i) => i.id)
    const done = Object.fromEntries(ids.map((id) => [id, { at: 1 }]))
    expect(stepProgress(step, input({ done })).complete).toBe(true)
    expect(stepProgress(step, input({ done: { [ids[0]]: { at: 1 } } })).complete).toBe(false)
  })

  it('links each step to its page', () => {
    expect(stepLink({ kind: 'topic', topic: 'particles' }, 'N5')).toBe('/topic/particles?level=N5')
    expect(stepLink({ kind: 'kanji', lesson: 2 }, 'N5')).toBe('/level/N5/kanji/2')
    expect(stepLink({ kind: 'reading', format: 'cloze' }, 'N5')).toBe('/level/N5/reading/cloze')
    expect(stepLink({ kind: 'mock' }, 'N5')).toBe('/mock/N5')
    expect(pathTotals(path, input())).toEqual({ done: 0, total: 123 })
  })
})

describe('backup', () => {
  it('exports and re-imports finished activities and the listening speed', () => {
    const progress = { cards: {}, mistakes: {}, days: {}, checkpoints: {}, unlocked: [], conj: {}, done: { kana: { at: 5, score: 95 } } }
    const file = buildExport(progress as never, { ...DEFAULT_SETTINGS, listenRate: '0.7' })
    const back = parseExport(JSON.stringify(file))!
    expect(back.progress.done).toEqual({ kana: { at: 5, score: 95 } })
    expect(back.settings?.listenRate).toBe('0.7')
  })

  it('still reads an export made before the study path existed', () => {
    const old = { app: 'jlpt-study', version: 1, exportedAt: 'x', progress: { cards: {}, mistakes: {}, days: {}, checkpoints: {}, unlocked: [] } }
    expect(parseExport(JSON.stringify(old))?.progress.done).toEqual({})
  })
})

describe('usage (用法) items', () => {
  const word = { ...n5.vocab.find((v) => v.word === '食べる')!, id: 'n4-v-9001' } as VocabItem
  const item = {
    id: 'n4-u-001',
    word: word.id,
    options: [
      '{朝|あさ}ご{飯|はん}を{食|た}べました。',
      '{本|ほん}を{食|た}べました。',
      '{電車|でんしゃ}を{食|た}べました。',
      '{音楽|おんがく}を{食|た}べました。',
    ],
    answer: 0,
    translation: { en: 'I ate breakfast.', zhHant: '我吃了早餐。' },
    explain: { en: 'Only food can be eaten.', zhHant: '只有食物能「{食|た}べる」。' },
  }

  it('finds the stem of verbs, adjectives and する-nouns in every sentence', () => {
    expect(usageStems('食べる', 'たべる')).toEqual(['食べ', 'たべ'])
    expect(usageStems('固い', 'かたい', ['硬い'])).toEqual(['固', 'かた', '硬'])
    expect(usageStems('準備する', 'じゅんびする')).toEqual(['準備', 'じゅんび'])
    expect(checkpointProblems({ level: 'N4', paraphrase: [], passages: [], usage: [item] }, new Set([word.id]), new Map([[word.id, word]]))).toEqual([])
    const broken = { ...item, options: [...item.options.slice(0, 3), '{水|みず}を{飲|の}みました。'] }
    expect(checkpointProblems({ level: 'N4', paraphrase: [], passages: [], usage: [broken] }, new Set([word.id]), new Map([[word.id, word]]))).toHaveLength(1)
  })

  it('becomes a question that shows the word and keeps the right sentence', () => {
    for (let seed = 1; seed < 6; seed++) {
      const q = usageQuestion(item, word, mulberry32(seed))
      expect(q.variant).toBe('usage')
      expect(q.itemIds).toEqual([word.id])
      expect(txt(q.prompt!)).toBe('食べる')
      expect(txt(q.options[q.answer])).toBe('朝ご飯を食べました。')
    }
  })
})

describe('every finished level', () => {
  const levels = (JSON.parse(readFileSync(fileURLToPath(new URL('../content/levels.json', import.meta.url)), 'utf8')) as { done: Level[] }).done
  const guide = GuideSchema.parse(read('guide.json'))
  it.each(levels)('%s can supply and build every item type of its mock exam', (level) => {
    const lv = level.toLowerCase()
    const content = {
      level,
      vocab: withCheckedVocab(read(`vocab/${lv}.json`) as VocabItem[], lv),
      grammar: withCheckedGrammar((read(`grammar/${lv}.json`) as { points: GrammarPoint[] }).points, lv),
      checkpoint: CheckpointDataSchema.parse(read(`checkpoint/${lv}.json`)),
      reading: ReadingFileSchema.parse(read(`reading/${lv}.json`)),
      listening: ListeningFileSchema.parse(read(`listening/${lv}.json`)).items,
    }
    const info = guide.levels.find((l) => l.level === level)!
    const supply = mockSupply(content)
    for (const [t, n] of Object.entries(info.mock)) expect(supply[t as keyof typeof supply], `${level} ${t}`).toBeGreaterThanOrEqual(n!)
    const parts = buildMock(content, info, mulberry32(2)).flatMap((s) => s.parts)
    expect(new Set(parts.map((p) => p.itemType))).toEqual(new Set(Object.keys(info.mock)))
  })
})
