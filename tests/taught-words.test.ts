/**
 * Teach before use, strictly: N5 "Sentence basics" (step 3) teaches concepts only, the conjugated forms belong to the
 * grammar lessons that teach them, and a question may only use words and kanji earlier steps have taught
 * (scripts/lib/taughtWords.ts, run by npm run validate).
 */
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { listeningProblems, topicLevelProblems } from '../scripts/lib/checks.ts'
import { loadTokenizer } from '../scripts/lib/particles.ts'
import { FormDetector, audit, loadLevel, loadTopics, vocabWords, type FullTokenizer, type LevelData } from '../scripts/lib/taught.ts'
import { WORD_BASELINE_FILE, shrinkBaseline, wordAudit, wordProblems, type WordBaseline, type WordFinding } from '../scripts/lib/taughtWords.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { LEVELS, type Level, type TopicLevel, type TopicQuiz } from '../src/data/schema.ts'

let tok: FullTokenizer
let det: FormDetector
let levels: LevelData[]
const features = (s: string) => det.uses(s).map((u) => u.feature)
const n5 = () => structuredClone(levels.find((d) => d.level === 'N5')!)
const basics = (d: LevelData) => d.topics.get('sentence-basics')!.levels.find((l) => l.level === 'N5')!

beforeAll(async () => {
  tok = (await loadTokenizer()) as unknown as FullTokenizer
  det = new FormDetector(tok, vocabWords())
  levels = LEVELS.map((l) => loadLevel(l, loadTopics())!).filter(Boolean)
}, 120_000)

describe('each conjugated form belongs to the grammar lesson that teaches it', () => {
  it('ます and です are the polite endings of step 3', () => {
    expect(features('パンをたべます。')).toEqual(['polite'])
  })
  it('〜ません, 〜ました and 〜ませんでした are taught in grammar 3', () => {
    expect(features('コーヒーを飲みません。')).toEqual(['politeForms'])
    expect(features('映画を見ました。')).toEqual(['politeForms'])
    expect(features('テレビを見ませんでした。')).toEqual(['politeForms'])
    expect(features('時間がありません。')).toEqual(['politeForms'])
  })
  it('noun + じゃありません is grammar 1', () => {
    expect(features('私は学生じゃありません。')).toEqual(['nounNeg'])
    expect(features('私は学生ではありません。')).toEqual(['nounNeg'])
    expect(features('私は学生じゃないです。')).toEqual(['nounNeg'])
  })
  it('adjectives with です and でした are grammar 5', () => {
    expect(features('この部屋は広くないです。')).toEqual(['adjPolite'])
    expect(features('旅行は楽しかったです。')).toEqual(['adjPolite'])
    expect(features('この部屋は静かじゃありません。')).toEqual(['adjPolite'])
    expect(features('この部屋は広くありません。')).toEqual(['adjPolite'])
    expect(features('昨日は日曜日でした。')).toEqual(['deshita'])
    expect(features('学生じゃありませんでした。')).toEqual(['deshita'])
  })
})

/** The old step-3 question that tested an い-adjective negative. */
const oldQuestion: TopicQuiz = {
  id: 'n5-q-sentence-basics-99',
  ja: 'この{部屋|へや}は（　）ないです。',
  options: ['{広|ひろ}く', '{広|ひろ}い', '{広|ひろ}じゃ', '{広|ひろ}いく'],
  answer: 0,
  explain: { en: 'x', zhHant: 'x' },
}

describe('Sentence basics (N5 step 3) teaches concepts only', () => {
  it('the old い-adjective question is reported: its form and its words are taught later', () => {
    const d = n5()
    basics(d).sections[0].quiz.push(oldQuestion)
    const forms = audit([d], det).filter((f) => f.where === oldQuestion.id)
    expect(forms.map((f) => f.feature)).toEqual(['adjPolite'])
    const words = wordAudit([d], tok).filter((f) => f.where === oldQuestion.id)
    expect(words.map((f) => f.word)).toEqual(['この、部屋、広い'])
  }, 300_000)

  it('its page has no conjugation table and its drill no conjugated form', () => {
    const page = basics(levels.find((d) => d.level === 'N5')!)
    const ja = page.sections.flatMap((s) => [
      ...s.blocks.flatMap((b) => (b.type === 'table' ? b.rows.flat().filter((c): c is string => typeof c === 'string') : [])),
      ...s.quiz.flatMap((q) => [q.ja ?? '', ...q.options.filter((o): o is string => typeof o === 'string')]),
    ])
    for (const t of ja.map(stripFurigana)) expect(t).not.toMatch(/ません|ました|でした|じゃ|くない|かった|ない/)
    expect(page.sections.map((s) => s.id)).toEqual(['word-order', 'particles-roles', 'polite-endings'])
  })

  it('every word in its drill is a kana word shown with its meaning', () => {
    const d = levels.find((x) => x.level === 'N5')!
    expect(wordAudit([d], tok).filter((f) => f.step === 'topic:sentence-basics')).toEqual([])
    expect(audit([d], det).filter((f) => f.step === 'topic:sentence-basics' && /^n5-q-/.test(f.where))).toEqual([])
  }, 300_000)

  it('the conjugation questions moved to grammar 1 and 5', () => {
    const fill = (id: string) => levels.find((x) => x.level === 'N5')!.grammar.points.find((p) => p.id === id)!.fill.map((f) => f.ja)
    expect(fill('n5-g-002')).toContain('私は先生（　）。')
    expect(fill('n5-g-025')).toContain('この部屋は（　）ないです。')
    expect(fill('n5-g-027')).toContain('昨日は日曜日（　）。')
    expect(fill('n5-g-028')).toContain('元気（　）子供ですね。')
  })
})

describe('a question uses only words earlier steps taught', () => {
  it('a word from a later vocabulary lesson is reported, even with furigana', () => {
    const d = n5()
    d.grammar.points.find((p) => p.id === 'n5-g-001')!.fill[0].furigana = '{図書館|としょかん}は（　）です。'
    const out = wordAudit([d], tok).filter((f) => f.where === 'n5-g-001 fill 1')
    expect(out[0]?.word).toBe('図書館')
  }, 300_000)

  it('a kana word in the word list of a question counts as explained', () => {
    const d = n5()
    const q: TopicQuiz = { ...oldQuestion, id: 'n5-q-sentence-basics-98', ja: 'らくだが（　）。', options: ['います', 'あります'], gloss: [{ ja: 'らくだ', meaning: { en: 'camel', zhHant: '駱駝' } }] }
    basics(d).sections[0].quiz.push(q)
    expect(wordAudit([d], tok).filter((f) => f.where.startsWith(q.id)).map((f) => f.word)).toEqual([])
    delete q.gloss
    expect(wordAudit([d], tok).filter((f) => f.where.startsWith(q.id)).map((f) => f.word)).toEqual(['らくだ'])
  }, 300_000)

  it('a word list may only explain kana words the question uses', () => {
    const page = structuredClone(basics(levels.find((x) => x.level === 'N5')!)) as TopicLevel
    page.sections[0].quiz[1].gloss = [{ ja: '{水|みず}', meaning: { en: 'water', zhHant: '水' } }, { ja: 'ねこ', meaning: { en: 'cat', zhHant: '貓' } }]
    const out = topicLevelProblems(page).filter((p) => p.includes('gloss'))
    expect(out).toEqual([expect.stringMatching(/must be a kana word/), expect.stringMatching(/is not used in the question/)])
  })

  it('診る may be explained by the question, but only with its reading and when it is used', () => {
    const gloss = (ja: string, option: string) => {
      const page = structuredClone(basics(levels.find((x) => x.level === 'N5')!)) as TopicLevel
      page.sections[0].quiz[1].options = [option, '{食|た}べました。']
      page.sections[0].quiz[1].gloss = [{ ja, meaning: { en: 'to examine a patient', zhHant: '（醫生）看病人' } }]
      return topicLevelProblems(page).filter((p) => p.includes('gloss'))
    }
    expect(gloss('{診|み}る', '{診|み}てもらいました。')).toEqual([])
    expect(gloss('診る', '{診|み}てもらいました。')).toEqual([expect.stringMatching(/must be a kana word/)])
    expect(gloss('{診|み}る', '{見|み}てもらいました。')).toEqual([expect.stringMatching(/is not used in the question/)])
  })

  it('N5 has no question with a word it has not taught', () => {
    const words = wordAudit(levels, tok).filter((f) => f.level === 'N5')
    expect(words.map((f) => `${f.where}: ${f.text} (${f.word})`)).toEqual([])
  }, 300_000)

  it('N4–N1 questions may only leave the baseline, never join it', () => {
    const baseline = JSON.parse(readFileSync(WORD_BASELINE_FILE, 'utf8')) as WordBaseline
    expect(baseline.N5).toBeUndefined()
    expect(wordProblems(wordAudit(levels, tok), baseline)).toEqual([])
  }, 300_000)
})

describe('the baseline', () => {
  const f = (over: Partial<WordFinding>): WordFinding => ({ level: 'N4', n: 3, step: 'grammar:1', where: 'n4-g-001 fill 1', text: 'あ。', word: '猫', ...over })
  it('a listed question passes, a new one fails, N5 can never be listed, a fixed one must be removed', () => {
    const b: WordBaseline = { N4: ['n4-g-001 fill 1｜あ。', 'n4-g-002 fill 1｜い。'] }
    const out = wordProblems([f({}), f({ where: 'n4-g-009 fill 1' }), f({ level: 'N5', where: 'n4-g-001 fill 1' })], { ...b, N5: ['n4-g-001 fill 1｜あ。'] })
    expect(out).toEqual([
      expect.stringMatching(/^taught before use: N4 .*n4-g-009 fill 1/),
      expect.stringMatching(/^taught before use: N5 /),
      expect.stringMatching(/N5 「n4-g-001 fill 1｜あ。」 no longer uses/),
      expect.stringMatching(/N4 「n4-g-002 fill 1｜い。」 no longer uses/),
    ])
    expect(shrinkBaseline([f({})], b)).toEqual({ N4: ['n4-g-001 fill 1｜あ。'] })
  })
})

describe('a glossary or a gloss explains an untaught word of a question from N3 on only', () => {
  const camel = { ja: 'カピバラ', meaning: { en: 'capybara', zhHant: '水豚' } }
  /** The words of one edited question that the audit reports for a level (the other levels stay as they are). */
  function reported(level: Level, edit: (d: LevelData) => string): string[] {
    const d = structuredClone(levels.find((x) => x.level === level)!)
    const where = edit(d)
    return wordAudit(levels.map((x) => (x.level === level ? d : x)), tok)
      .filter((f) => f.level === level && f.where === where)
      .map((f) => f.word)
  }
  const reading = (glossed: boolean) => (d: LevelData) => {
    const p = d.reading!.passages.find((x) => x.format === 'short')!
    p.questions[0].q = 'カピバラはどこにいますか。'
    p.glossary = p.glossary.filter((g) => g.ja !== camel.ja)
    if (glossed) p.glossary.push(camel)
    return `${p.id} question 1`
  }
  const listening = (glossed: boolean) => (d: LevelData) => {
    const it = d.listening!.items.find((x) => x.format === 'task')!
    it.question = 'カピバラはどこにいますか。'
    if (glossed) it.gloss = [camel]
    else delete it.gloss
    return `${it.id} question`
  }

  it('N3–N1 reading: the passage glossary excuses the word', () => {
    for (const l of ['N3', 'N2', 'N1'] as const) {
      expect(reported(l, reading(false)), l).toEqual(['カピバラ'])
      expect(reported(l, reading(true)), l).toEqual([])
    }
  }, 300_000)

  it('N5 and N4 reading: the glossary does not excuse it', () => {
    for (const l of ['N5', 'N4'] as const) expect(reported(l, reading(true)), l).toEqual(['カピバラ'])
  }, 300_000)

  it('N3–N1 listening: the item gloss excuses the word; N4 does not take it', () => {
    for (const l of ['N3', 'N2', 'N1'] as const) {
      expect(reported(l, listening(false)), l).toEqual(['カピバラ'])
      expect(reported(l, listening(true)), l).toEqual([])
    }
    expect(reported('N4', listening(true))).toEqual(['カピバラ'])
  }, 300_000)

  it('a listening gloss is only allowed at N3–N1 and must be heard in the item', () => {
    const it = structuredClone(levels.find((x) => x.level === 'N3')!.listening!.items.find((x) => x.format === 'task')!)
    it.question = 'カピバラはどこにいますか。'
    it.gloss = [camel]
    expect(listeningProblems(it, 'N3').filter((p) => p.includes('gloss'))).toEqual([])
    expect(listeningProblems(it, 'N4').filter((p) => p.includes('gloss'))).toEqual([expect.stringMatching(/a gloss is for N3–N1/)])
    it.gloss = [{ ja: 'ねこ', meaning: { en: 'cat', zhHant: '貓' } }]
    expect(listeningProblems(it, 'N3').filter((p) => p.includes('gloss'))).toEqual([expect.stringMatching(/not in the item/)])
  })
})
