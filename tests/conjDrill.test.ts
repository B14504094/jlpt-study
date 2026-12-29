import { describe, expect, it } from 'vitest'
import { conjReference } from '../src/data/conjugation.ts'
import { ConjReferenceSchema, LEVELS, type VocabItem } from '../src/data/schema.ts'
import { buildCheckpoint } from '../src/lib/checkpoint.ts'
import { ADJ_FORMS, VERB_FORMS, VERB_FORM_LEVEL, conjugate, type ConjForm } from '../src/lib/conjugate.ts'
import {
  DRILL_ADJ_FORMS,
  GROUP_KEY,
  N5_VERB_FORMS,
  baseItemId,
  buildConjSession,
  checkpointVerbForms,
  conjCheckpointQuestions,
  conjGroupQuestion,
  conjId,
  conjKeyOf,
  conjMcQuestion,
  conjQuestionForId,
  conjTypeQuestion,
  conjWrongs,
  describeConjItem,
  drillAnswer,
  drillPool,
  drillable,
  isConjItem,
  parseConjId,
  ruleFor,
} from '../src/lib/conjDrill.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { checkReading } from '../src/lib/kana.ts'
import { buildMistakesPractice } from '../src/lib/practiceSession.ts'
import { buildReviewSession, isKnownItem } from '../src/lib/questions.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import type { McQuestion, Question } from '../src/lib/types.ts'
import { adjTypeOf, conjugableOf, verbGroupOf, withWordClass, wordClassProblems } from '../src/lib/wordClass.ts'
import { DEFAULT_DRILL, cleanDrill } from '../src/store/drill.ts'
import { conjReferenceProblems } from '../scripts/lib/checks.ts'
import { allGrammarIds, levelFiles, n5, txt } from './helpers.ts'

const vocab = n5.vocab
const byId = new Map(vocab.map((v) => [v.id, v]))
const byWord = (word: string): VocabItem => {
  const v = vocab.find((x) => x.word === word)
  if (!v) throw new Error(`no N5 word ${word}`)
  return v
}
const pool = drillPool(vocab)
const KANA = /^[ぁ-ゖァ-ヺー]+$/

describe('verb group and adjective type on vocabulary', () => {
  it('is set on every N5 verb and adjective, and matches the part of speech', () => {
    let verbs = 0
    let adjs = 0
    for (const v of vocab) {
      expect(wordClassProblems(v), v.word).toEqual([])
      expect(v.verbGroup, v.word).toBe(verbGroupOf(v.pos))
      expect(v.adjType, v.word).toBe(adjTypeOf(v.pos))
      if (v.verbGroup !== undefined) verbs++
      if (v.adjType !== undefined) adjs++
    }
    expect(verbs).toBeGreaterThan(100)
    expect(adjs).toBeGreaterThan(70)
  })

  it('reports a verb or adjective whose field is missing or wrong', () => {
    const taberu = byWord('食べる')
    expect(wordClassProblems({ ...taberu, verbGroup: undefined })).toHaveLength(1)
    expect(wordClassProblems({ ...taberu, verbGroup: 1 })).toHaveLength(1)
    const takai = byWord('高い')
    expect(wordClassProblems({ ...takai, adjType: undefined })).toHaveLength(1)
    expect(wordClassProblems({ ...takai, adjType: 'na' })).toHaveLength(1)
    expect(wordClassProblems({ ...byWord('水'), verbGroup: 2 })).toHaveLength(1)
  })

  it('derives the fields from the part of speech, right after it', () => {
    const made = withWordClass({ word: '読む', pos: ['v5', 'vt'] as const, lesson: 1 })
    expect(made.verbGroup).toBe(1)
    expect(Object.keys(made)).toEqual(['word', 'pos', 'verbGroup', 'lesson'])
    expect(withWordClass({ pos: ['adj-na'] as const }).adjType).toBe('na')
    expect(withWordClass({ pos: ['n'] as const, verbGroup: 2 })).toEqual({ pos: ['n'] })
  })

  it('knows the look-alike Group 1 verbs of N5', () => {
    for (const word of ['帰る', '入る', '走る', '知る', '切る', '要る']) expect(byWord(word).verbGroup, word).toBe(1)
    for (const word of ['着る', '見る', '起きる', '食べる', '寝る']) expect(byWord(word).verbGroup, word).toBe(2)
    expect(byWord('来る').verbGroup).toBe(3)
    expect(byWord('する').verbGroup).toBe(3)
  })

  it('turns a noun that takes する into its dictionary form', () => {
    const noun = vocab.find((v) => v.pos.includes('vs') && v.pos.includes('n') && !v.word.endsWith('する'))!
    const c = conjugableOf(noun)!
    expect(c.word).toBe(`${noun.word}する`)
    expect(c.group).toBe(3)
    expect(conjugate(c.word, c.reading, c.group, 'te')?.word).toBe(`${noun.word}して`)
  })
})

describe('conjugation progress ids', () => {
  it('round-trips a word and a form', () => {
    expect(conjId('n5-v-0123', 'te')).toBe('n5-v-0123#te')
    expect(parseConjId('n5-v-0123#te')).toEqual({ vocabId: 'n5-v-0123', target: 'te' })
    expect(parseConjId('n5-v-0123#group')).toEqual({ vocabId: 'n5-v-0123', target: GROUP_KEY })
    expect(parseConjId('n5-v-0123')).toBeUndefined()
    expect(parseConjId('n5-v-0123#nonsense')).toBeUndefined()
    expect(baseItemId('n5-v-0123#te')).toBe('n5-v-0123')
    expect(baseItemId('n5-g-001')).toBe('n5-g-001')
  })

  it('accepts only ids a question can be made for', () => {
    const iku = byWord('行く')
    const takai = byWord('高い')
    expect(isConjItem(conjId(iku.id, 'te'), byId)).toBe(true)
    expect(isConjItem(conjId(iku.id, GROUP_KEY), byId)).toBe(true)
    expect(isConjItem(conjId(iku.id, 'adverb'), byId)).toBe(false)
    expect(isConjItem(conjId(takai.id, 'past'), byId)).toBe(true)
    expect(isConjItem(conjId(takai.id, 'masu'), byId)).toBe(false)
    expect(isConjItem(conjId(takai.id, GROUP_KEY), byId)).toBe(false)
    expect(isConjItem(conjId(byWord('水').id, 'te'), byId)).toBe(false)
    expect(isConjItem('n5-v-9999#te', byId)).toBe(false)
    expect(isKnownItem(conjId(iku.id, 'te'), { vocab: byId, grammar: new Map() })).toBe(true)
  })

  it('describes an id for the mistakes list', () => {
    const d = describeConjItem(conjId(byWord('行く').id, 'te'), byId)!
    expect(d.prompt.word).toBe('行く')
    expect(d.answer?.word).toBe('行って')
    expect(describeConjItem(conjId(byWord('飲む').id, 'dict'), byId)?.prompt.word).toBe('飲みます')
    expect(describeConjItem(conjId(byWord('帰る').id, GROUP_KEY), byId)?.word.group).toBe(1)
  })
})

describe('what the drill asks', () => {
  it('uses verbs of all three groups and both kinds of adjective', () => {
    for (const g of [1, 2, 3]) expect(pool.verbs.some((e) => e.c.group === g)).toBe(true)
    for (const g of ['i', 'na']) expect(pool.adjs.some((e) => e.c.group === g)).toBe(true)
    expect(pool.verbs.length).toBeGreaterThan(100)
    expect(pool.adjs.length).toBeGreaterThan(50)
  })

  it('leaves out suffixes and forms that do not exist', () => {
    for (const e of [...pool.verbs, ...pool.adjs]) expect(e.v.word).not.toContain('〜')
    for (const v of vocab) if (v.word.includes('〜')) expect(drillable(v)).toBeUndefined()
    const aru = drillable(byWord('ある'))!
    expect(drillAnswer(aru, 'potential')).toBeUndefined()
    expect(drillAnswer(aru, 'nai')?.word).toBe('ない')
    expect(drillAnswer(drillable(byWord('できる'))!, 'potential')).toBeUndefined()
    expect(drillAnswer(drillable(byWord('高い'))!, 'present')).toBeUndefined()
  })

  it('makes a valid multiple-choice question for every N5 verb in every form', () => {
    const rng = mulberry32(7)
    let made = 0
    for (const { v, c } of pool.verbs) {
      for (const form of VERB_FORMS) {
        const answer = drillAnswer(c, form)
        const q = conjMcQuestion(v, c, form, rng)
        if (!answer) {
          expect(q, `${c.word} ${form}`).toBeUndefined()
          continue
        }
        expect(q, `${c.word} ${form}`).toBeDefined()
        if (!q) continue
        made++
        const options = q.options.map(txt)
        expect(options, `${c.word} ${form}`).toHaveLength(4)
        expect(new Set(options).size, `${c.word} ${form}: ${options.join(' ')}`).toBe(4)
        // 来る is written the same in every form, so its choices are in kana.
        expect([answer.word, answer.reading]).toContain(options[q.answer])
        for (const alt of answer.alt) expect(options.filter((_, i) => i !== q.answer)).not.toContain(alt.word)
        expect(q.itemIds).toEqual([conjId(v.id, form)])
        expect(q.form).toBe(form)
        expect(q.explain?.en).toBeTruthy()
        expect(q.explain?.zhHant).toBeTruthy()
      }
    }
    expect(made).toBeGreaterThan(pool.verbs.length * 14)
  })

  it('makes a valid multiple-choice question for every N5 adjective in every form', () => {
    const rng = mulberry32(8)
    for (const { v, c } of pool.adjs) {
      for (const form of DRILL_ADJ_FORMS) {
        const answer = drillAnswer(c, form)!
        const q = conjMcQuestion(v, c, form, rng)!
        expect(q, `${c.word} ${form}`).toBeDefined()
        const options = q.options.map(txt)
        expect(new Set(options).size, `${c.word} ${form}: ${options.join(' ')}`).toBe(4)
        expect(options[q.answer]).toBe(answer.word)
      }
    }
  })

  it('offers the regularised form as a wrong choice for the exceptions', () => {
    const cases: [string, ConjForm, string][] = [
      ['行く', 'te', '行いて'],
      ['行く', 'ta', '行いた'],
      ['ある', 'nai', 'あらない'],
      ['いい', 'past', 'いかった'],
      ['いい', 'negative', 'いくない'],
    ]
    for (const [word, form, wrong] of cases) {
      const v = byWord(word)
      for (const seed of [1, 2, 3, 4, 5]) {
        const q = conjMcQuestion(v, drillable(v)!, form, mulberry32(seed))!
        expect(q.options.map(txt), `${word} ${form}`).toContain(wrong)
      }
    }
  })

  it('shows 来る choices in kana', () => {
    const kuru = byWord('来る')
    const q = conjMcQuestion(kuru, drillable(kuru)!, 'nai', mulberry32(3))!
    const options = q.options.map(txt)
    expect(options[q.answer]).toBe('こない')
    for (const o of options) expect(o).toMatch(KANA)
    // The other readings of 来 are the natural mistakes.
    expect(options.some((o) => o === 'きない' || o === 'くない')).toBe(true)
  })

  it('asks for a typed answer and accepts kana, romaji, kanji and alternative forms', () => {
    const iku = byWord('行く')
    const q = conjTypeQuestion(iku, drillable(iku)!, 'te')!
    expect(q.reading).toBe('いって')
    expect(q.form).toBe('te')
    expect(stripFurigana(q.word)).toBe('行く')
    expect(stripFurigana(q.answer!)).toBe('行って')
    for (const typed of ['いって', 'itte', 'イッテ', '行って']) expect(checkReading(typed, q.reading, q.accept), typed).toBe(true)
    for (const typed of ['いいて', 'iite', 'いく', '']) expect(checkReading(typed, q.reading, q.accept), typed).toBe(false)
    expect(q.explain?.en).toContain('Exception')

    const miru = byWord('見る')
    const order = conjTypeQuestion(miru, drillable(miru)!, 'imperative')!
    expect(checkReading('miro', order.reading, order.accept)).toBe(true)
    expect(checkReading('みよ', order.reading, order.accept)).toBe(true)
    expect(stripFurigana(order.answer!)).toBe('見ろ／見よ')

    // The dictionary form is asked from the ます-form.
    const nomu = byWord('飲む')
    const dict = conjTypeQuestion(nomu, drillable(nomu)!, 'dict')!
    expect(stripFurigana(dict.word)).toBe('飲みます')
    expect(dict.reading).toBe('のむ')
  })

  it('types every N5 verb form in kana', () => {
    for (const { v, c } of pool.verbs) {
      for (const form of VERB_FORMS) {
        const q = conjTypeQuestion(v, c, form)
        if (!q) continue
        expect(q.reading, `${c.word} ${form}`).toMatch(KANA)
        expect(checkReading(q.reading, q.reading, q.accept)).toBe(true)
      }
    }
  })

  it('asks which group a verb belongs to and explains why', () => {
    const kaeru = byWord('帰る')
    const q = conjGroupQuestion(kaeru, drillable(kaeru)!)!
    expect(q.variant).toBe('conjGroup')
    expect(q.options).toHaveLength(3)
    expect(q.answer).toBe(0)
    expect(q.explain).toEqual(conjReference.lookalikes.intro)
    expect(q.itemIds).toEqual([conjId(kaeru.id, GROUP_KEY)])
    expect(conjGroupQuestion(byWord('食べる'), drillable(byWord('食べる'))!)?.answer).toBe(1)
    expect(conjGroupQuestion(byWord('来る'), drillable(byWord('来る'))!)?.answer).toBe(2)
    expect(conjGroupQuestion(byWord('高い'), drillable(byWord('高い'))!)).toBeUndefined()
  })

  it('explains a wrong answer with the rule of the word’s own group', () => {
    const kaku = drillable(byWord('書く'))!
    const rule = ruleFor(kaku, 'te')!
    expect(rule.en).toContain('Group 1')
    expect(rule.en).toContain('く → いて')
    expect(stripFurigana(rule.en)).toContain('書く → 書いて')
    expect(rule.zhHant).toContain('第Ⅰ類')
    expect(stripFurigana(rule.zhHant)).toContain('「書く → 書いて」')
    expect(ruleFor(drillable(byWord('食べる'))!, 'nai')?.en).toContain('Group 2')
    expect(ruleFor(drillable(byWord('高い'))!, 'past')?.en).toContain('かった')
    expect(ruleFor(drillable(byWord('いい'))!, 'past')?.en).toContain('Exception')
  })

  it('names the form a question trains, for the accuracy statistics', () => {
    const iku = byWord('行く')
    const c = drillable(iku)!
    expect(conjKeyOf(conjTypeQuestion(iku, c, 'te')!)).toBe('te')
    expect(conjKeyOf(conjMcQuestion(iku, c, 'nai', mulberry32(1))!)).toBe('nai')
    expect(conjKeyOf(conjGroupQuestion(iku, c)!)).toBe(GROUP_KEY)
    for (const q of buildCheckpoint(n5, mulberry32(1))) {
      expect(conjKeyOf(q) !== undefined, q.qid).toBe(q.section === 'conjugation')
    }
  })
})

describe('conjugation drill sessions', () => {
  const formOf = (q: Question) => parseConjId(q.itemIds[0])!.target

  it('asks only the chosen forms, each on a different word', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const qs = buildConjSession(vocab, { verbForms: ['te', 'nai'], adjForms: ['past'], kinds: ['type', 'mc'], size: 15 }, mulberry32(seed))
      expect(qs).toHaveLength(15)
      expect(new Set(qs.map((q) => q.itemIds[0])).size).toBe(15)
      expect(new Set(qs.map((q) => q.qid)).size).toBe(15)
      for (const q of qs) expect(['te', 'nai', 'past']).toContain(formOf(q))
      expect(new Set(qs.map(formOf)).size).toBe(3)
      expect(new Set(qs.map((q) => q.kind))).toEqual(new Set(['type', 'mc']))
    }
  })

  it('respects the chosen question types', () => {
    const typed = buildConjSession(vocab, { verbForms: N5_VERB_FORMS, adjForms: [], kinds: ['type'] }, mulberry32(1))
    expect(typed).toHaveLength(12)
    for (const q of typed) expect(q.kind).toBe('type')
    const groups = buildConjSession(vocab, { verbForms: [], adjForms: [], kinds: ['group'], size: 10 }, mulberry32(2))
    expect(groups).toHaveLength(10)
    for (const q of groups) expect(q.kind === 'mc' && q.variant).toBe('conjGroup')
    const mixed = buildConjSession(vocab, { verbForms: VERB_FORMS, adjForms: DRILL_ADJ_FORMS, kinds: ['type', 'mc', 'group'], size: 30 }, mulberry32(3))
    expect(mixed).toHaveLength(30)
    expect(mixed.some((q) => q.kind === 'mc' && q.variant === 'conjGroup')).toBe(true)
    expect(mixed.some((q) => q.kind === 'type')).toBe(true)
    expect(mixed.some((q) => q.kind === 'mc' && q.variant === 'conj')).toBe(true)
  })

  it('covers every group over a few sessions', () => {
    const groups = new Set<unknown>()
    for (const seed of [1, 2, 3]) {
      for (const q of buildConjSession(vocab, { verbForms: N5_VERB_FORMS, adjForms: [], kinds: ['mc'], size: 30 }, mulberry32(seed))) {
        groups.add(byId.get(baseItemId(q.itemIds[0]))!.verbGroup)
      }
    }
    expect(groups).toEqual(new Set([1, 2, 3]))
  })

  it('is empty when nothing can be asked', () => {
    expect(buildConjSession(vocab, { verbForms: [], adjForms: [], kinds: ['type', 'mc'] }, mulberry32(1))).toEqual([])
    expect(buildConjSession(vocab, { verbForms: ['te'], adjForms: [], kinds: [] }, mulberry32(1))).toEqual([])
    expect(buildConjSession([], { verbForms: ['te'], adjForms: [], kinds: ['mc', 'group'] }, mulberry32(1))).toEqual([])
  })

  it('keeps the drill settings to known values', () => {
    expect(cleanDrill(undefined)).toEqual(DEFAULT_DRILL)
    expect(DEFAULT_DRILL.verbForms).toEqual(['masu', 'dict', 'nai', 'nakatta', 'te', 'ta'])
    const cleaned = cleanDrill({ levels: ['N4', 'N9' as never], verbForms: ['ta', 'te', 'bogus' as never], adjForms: ['present'], kinds: [], size: 99 })
    expect(cleaned).toEqual({ levels: ['N4'], verbForms: ['te', 'ta'], adjForms: [], kinds: [], size: DEFAULT_DRILL.size, allVerbs: false })
    expect(cleanDrill({ ...cleaned, allVerbs: true }).allVerbs).toBe(true)
  })
})

describe('conjugation in reviews, mistakes and checkpoints', () => {
  const lookup = { vocab: byId, grammar: new Map(n5.grammar.map((g) => [g.id, g])), vocabPool: () => vocab }

  it('turns a conjugation id back into a question', () => {
    const id = conjId(byWord('行く').id, 'te')
    for (const seed of [1, 2, 3, 4]) {
      const q = conjQuestionForId(id, byId, mulberry32(seed))!
      expect(q.itemIds).toEqual([id])
      expect(conjKeyOf(q)).toBe('te')
    }
    expect(conjQuestionForId(conjId(byWord('帰る').id, GROUP_KEY), byId, mulberry32(1))?.kind).toBe('mc')
    expect(conjQuestionForId('n5-v-9999#te', byId, mulberry32(1))).toBeUndefined()
  })

  it('reviews and re-tests missed conjugations along with words and grammar', () => {
    const ids = [conjId(byWord('行く').id, 'te'), byWord('水').id, n5.grammar[0].id, conjId(byWord('高い').id, 'past')]
    const review = buildReviewSession(ids, lookup, mulberry32(1))
    expect(review.map((q) => q.itemIds[0])).toEqual(ids)
    const practice = buildMistakesPractice(ids, lookup, { prefs: { voice: false } }, mulberry32(1))
    expect(new Set(practice.map((q) => q.itemIds[0]))).toEqual(new Set(ids))
  })

  it('tests the basic forms at N5 and every form from N4 on', () => {
    expect(checkpointVerbForms('N5')).toEqual(VERB_FORMS.filter((f) => VERB_FORM_LEVEL[f] === 'N5'))
    for (const level of ['N4', 'N3', 'N2', 'N1'] as const) expect(checkpointVerbForms(level)).toEqual(VERB_FORMS)

    const later = new Set<string>()
    for (let seed = 1; seed <= 20; seed++) {
      const basic = conjCheckpointQuestions(vocab, 'N5', 4, mulberry32(seed))
      expect(basic).toHaveLength(4)
      let adjectives = 0
      for (const q of basic) {
        expect(q.section).toBe('conjugation')
        const { vocabId, target } = parseConjId(q.itemIds[0])!
        const item = byId.get(vocabId)!
        if (item.verbGroup === undefined) adjectives++
        else expect(N5_VERB_FORMS, `${item.word} ${target}`).toContain(target)
      }
      expect(adjectives).toBe(1)
      expect(new Set(basic.map((q) => baseItemId(q.itemIds[0]))).size).toBe(4)
      for (const q of conjCheckpointQuestions(vocab, 'N4', 4, mulberry32(seed))) {
        const { vocabId, target } = parseConjId(q.itemIds[0])!
        if (byId.get(vocabId)!.verbGroup !== undefined) later.add(VERB_FORM_LEVEL[target as keyof typeof VERB_FORM_LEVEL])
      }
    }
    expect(later).toEqual(new Set(['N5', 'N4']))
  })

  it('puts four conjugation questions into the N5 checkpoint', () => {
    for (const seed of [1, 2, 3]) {
      const qs = buildCheckpoint(n5, mulberry32(seed)).filter((q) => q.section === 'conjugation') as McQuestion[]
      expect(qs).toHaveLength(4)
      for (const q of qs) expect(q.variant).toBe('conj')
    }
  })
})

describe('conjugation reference content', () => {
  const grammarIds = allGrammarIds

  it('is valid and consistent with the conjugation engine', () => {
    expect(() => ConjReferenceSchema.parse(conjReference)).not.toThrow()
    expect(conjReferenceProblems(conjReference, grammarIds)).toEqual([])
  })

  it('has a rule for every form of every group, and for both kinds of adjective', () => {
    expect(conjReference.forms.map((f) => f.form)).toEqual([...VERB_FORMS])
    expect(conjReference.adjectives.forms.map((f) => f.form)).toEqual([...ADJ_FORMS])
    expect(conjReference.groups.map((g) => g.group)).toEqual([1, 2, 3])
  })

  it('links every N5 form to grammar points that exist, and N4 forms once N4 grammar is published', () => {
    for (const f of conjReference.forms) {
      if (VERB_FORM_LEVEL[f.form] === 'N5') expect(f.grammar.length, f.form).toBeGreaterThan(0)
      if (VERB_FORM_LEVEL[f.form] === 'N4' && [...grammarIds].some((id) => id.startsWith('n4-'))) {
        expect(f.grammar.some((id) => id.startsWith('n4-')), f.form).toBe(true)
      }
      for (const id of f.grammar) expect(grammarIds.has(id), `${f.form} → ${id}`).toBe(true)
    }
    for (const f of conjReference.adjectives.forms) {
      expect(f.grammar.length, f.form).toBeGreaterThan(0)
      for (const id of f.grammar) expect(grammarIds.has(id), `${f.form} → ${id}`).toBe(true)
    }
  })

  it('lists the Group 1 verbs that look like Group 2', () => {
    const words = conjReference.lookalikes.verbs.map((v) => v.word)
    for (const w of ['帰る', '入る', '走る', '知る', '切る', '要る', '減る', '喋る', '滑る', '限る', '握る', '蹴る', '焦る']) {
      expect(words).toContain(w)
    }
  })
})

describe('only what cannot be argued about', () => {
  const every = LEVELS.flatMap((l) => levelFiles(l).vocab)
  const one = (word: string) => drillable(every.find((v) => v.word === word)!)
  const wrongs = (word: string, form: ConjForm) => conjWrongs(one(word)!, form).map((w) => w.word)

  it('never offers a form people really say as a wrong choice', () => {
    expect(wrongs('食べる', 'causative')).not.toContain('食べらせる')
    expect(wrongs('食べる', 'causativePassive')).not.toContain('食べらされる')
    expect(wrongs('くれる', 'imperative')).not.toContain('くれろ')
    expect(wrongs('なさる', 'masu')).not.toContain('なさります')
    expect(wrongs('いらっしゃる', 'imperative')).not.toContain('いらっしゃれ')
    expect(wrongs('問う', 'te')).not.toContain('問って')
    expect(wrongs('きれい', 'present')).not.toContain('きれい')
    for (const form of ['te', 'ta', 'tara'] as const) expect(wrongs('食べる', form).length).toBeGreaterThanOrEqual(3)
    expect(wrongs('食べる', 'causative').length).toBeGreaterThanOrEqual(3)
    expect(wrongs('きれい', 'present').length).toBeGreaterThanOrEqual(3)
    expect(drillAnswer(one('ある')!, 'imperative')).toBeUndefined()
  })

  it('asks nothing about nouns that are not used as verbs or adjectives, nor the group of a verb with two', () => {
    for (const w of ['原因', '科学', '人柄', '在庫', '本当', '楽しみ']) expect(one(w), w).toBeUndefined()
    // A する verb, not an adjective.
    expect(one('冒険')).toMatchObject({ word: '冒険する', group: 3 })
    for (const w of ['いる', '得る', '愛する', 'いらっしゃる', 'ふける']) {
      const v = every.find((x) => x.word === w)!
      const c = drillable(v)!
      expect(conjGroupQuestion(v, c), w).toBeUndefined()
      // Still conjugated.
      expect(drillAnswer(c, 'te'), w).toBeDefined()
    }
  })
})
