/**
 * The "taught before use" check (scripts/lib/taught.ts, run by npm run validate): every form and grammar
 * point a step shows must be taught by an earlier step, or rewritten, or explained by a "Comes later" note.
 */
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { loadTokenizer } from '../scripts/lib/particles.ts'
import {
  AHEAD_FILE,
  FormDetector,
  GrammarDetector,
  audit,
  buildAhead,
  grammarPoints,
  loadLevel,
  loadTopics,
  syncNotes,
  taughtProblems,
  vocabWords,
  type AheadContent,
  type Finding,
  type FullTokenizer,
  type LevelData,
} from '../scripts/lib/taught.ts'
import { LEVELS, type TopicIndex } from '../src/data/schema.ts'

let det: FormDetector
let grammar: GrammarDetector
let levels: LevelData[]
const features = (s: string) => det.uses(s).map((u) => u.feature)

beforeAll(async () => {
  const tok = (await loadTokenizer()) as unknown as FullTokenizer
  det = new FormDetector(tok, vocabWords())
  levels = LEVELS.map((l) => loadLevel(l, loadTopics())!).filter(Boolean)
  grammar = new GrammarDetector(levels, tok)
}, 120_000)

describe('the detector', () => {
  it('reads 〜てみたい as 〜てみる + たい, not みたい (seems)', () => {
    expect(features('一度、富士山に登ってみたいです。')).toEqual(['te', 'teAux'])
    expect(features('明日は雨みたいです。')).toEqual(['hearsay'])
  })
  it('reads 叱らない as the ない-form, not 〜しか〜ない (only)', () => {
    expect(features('子どもを叱らないでください。')).toEqual(['naiForm'])
    expect(grammar.uses('子どもを叱らないでください。')).toEqual([])
    expect(grammar.uses('りんごが一つしかない。').map((u) => u.feature)).not.toContain('g:n3-g-063')
    expect(grammar.uses('雨が次第に強くなった。')).toEqual([])
  })
  it('does not take としても for として or ちょっといい for 〜といい', () => {
    expect(grammar.uses('彼は先生としても有名です。')).toEqual([])
    expect(grammar.uses('ちょっといいですか。')).toEqual([])
    expect(grammar.uses('明日晴れるといいなあ。').map((u) => u.feature)).toEqual(['g:n3-g-082'])
  })
  it('reads 静かじゃありません as the polite negative of an adjective, not plain', () => {
    expect(features('この部屋は静かじゃありません。')).toEqual(['adjPolite'])
  })
  it('labels a use with whole words', () => {
    expect(grammar.uses('先生、コーヒーを召し上がりますか。')[0].at).toBe('召し上がります')
    expect(det.uses('部屋がきれいになりました。')[0]).toEqual({ feature: 'naru', at: 'きれいになりました' })
  })
  it('a glossary word does not break a set phrase into grammar', () => {
    expect(grammar.uses('信用するに足らないと言われた。', ['信用するに足らない'])).toEqual([])
  })
})

const findings = () => audit(levels, det)
const ahead = (): AheadContent => JSON.parse(readFileSync(AHEAD_FILE, 'utf8')) as AheadContent

describe('the content', () => {
  it('uses nothing before it is taught, except where a note explains it', () => {
    expect(taughtProblems(findings(), ahead())).toEqual([])
  }, 300_000)

  it('flags plain forms in Sentence basics if Polite and plain comes back to step 3', () => {
    const n5 = levels.find((d) => d.level === 'N5')!
    const steps = n5.path.stages.flatMap((s) => s.steps)
    const plain = steps.find((s) => s.kind === 'topic' && s.topic === 'polite-plain')!
    const moved = structuredClone(n5)
    moved.path.stages = moved.path.stages.map((st) => ({ ...st, steps: st.steps.filter((s) => !(s.kind === 'topic' && s.topic === 'polite-plain')) }))
    const first = moved.path.stages[0].steps
    first.splice(first.findIndex((s) => s.kind === 'topic' && s.topic === 'sentence-basics') + 1, 0, plain)
    const out = audit([moved], det).filter((f) => f.step === 'topic:polite-plain')
    expect(out.map((f) => f.feature)).toContain('plain')
  }, 300_000)

  it('flags an N4 drill of every form at the start of the path (it drills forms taught later)', () => {
    const n4 = structuredClone(levels.find((d) => d.level === 'N4')!)
    // The drill step N3–N1 have (N4 has lessons instead, each teaching its own forms).
    const conj = { kind: 'conjugation' } as const
    n4.path.stages = n4.path.stages.map((st) => ({ ...st, steps: st.steps.filter((s) => s.kind !== 'conjugation') }))
    n4.path.stages[0].steps.unshift(conj)
    const out = audit([levels[0], n4], det).filter((f) => f.where === 'conjugation drill')
    expect(out.map((f) => f.feature)).toEqual(expect.arrayContaining(['potential', 'volitional', 'passive', 'causative']))
  }, 300_000)
})

describe('notes and problems', () => {
  const f = (over: Partial<Finding>): Finding => ({
    level: 'N5',
    n: 4,
    step: 'vocab:1',
    where: 'n5-v-0001 example',
    text: '待ってください。',
    feature: 'te',
    at: '待って',
    taught: 'N5 grammar:7',
    ...over,
  })

  it('a use needs a note; a note nothing uses is stale; a quiz use cannot be explained by a note', () => {
    expect(taughtProblems([f({})], {})[0]).toMatch(/explain it in content\/ahead.json/)
    expect(taughtProblems([f({})], { N5: { '待ってください。': [['待って', 'te']] } })).toEqual([])
    expect(taughtProblems([], { N5: { '待ってください。': [['待って', 'te']] } })[0]).toMatch(/remove the note/)
    const quiz = f({ where: 'quiz particles-09' })
    expect(taughtProblems([quiz], { N5: { '待ってください。': [['待って', 'te']] } })[0]).toMatch(/rewrite it with what earlier steps teach \(no note is shown there\)/)
  })

  it('syncNotes adds the missing notes and drops stale ones, never for a quiz', () => {
    const notes: AheadContent = { N5: { '古い。': [['古い', 'plain']] } }
    expect(syncNotes([f({}), f({ where: 'quiz x', text: '行こう。', feature: 'volitional' })], notes)).toEqual({ added: 1, removed: 1 })
    expect(notes).toEqual({ N5: { '待ってください。': [['待って', 'te']] } })
  })

  it('buildAhead links forms to their lesson or topic and grammar points to their page', () => {
    const topics: TopicIndex = [{ id: 'sentence-basics', title: { en: 'Sentence basics', zhHant: '句子的基本' }, summary: { en: '', zhHant: '' }, levels: [] }] as never
    const built = buildAhead(
      { N5: { 'お金がないから。': [['ないから', 'kara'], ['ない', 'naiForm']] }, N4: { 'もう召し上がりましたか。': [['召し上がりました', 'g:n4-g-093']] } },
      grammarPoints(),
      topics,
    )
    const [kara, nai] = built.N5!['お金がないから。']
    expect(kara).toMatchObject({ at: 'ないから', to: '/level/N5/grammar/11', where: { en: 'N5 grammar lesson 11', zhHant: 'N5 文法第 11 課' } })
    expect(nai).toMatchObject({ to: '/level/N5/grammar/8', where: { en: 'N5 grammar lesson 8', zhHant: 'N5 文法第 8 課' } })
    expect(built.N4!['もう召し上がりましたか。'][0].to).toBe('/grammar/n4-g-093')
    // A form that a topic page teaches: to the page.
    expect(buildAhead({ N5: { '行きます。': [['行きます', 'polite']] } }, grammarPoints(), topics).N5!['行きます。'][0]).toMatchObject({ to: '/topic/sentence-basics?level=N5', where: { zhHant: 'N5 主題：句子的基本' } })
  })
})
