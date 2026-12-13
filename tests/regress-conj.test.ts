import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { VocabItemSchema, type VocabItem } from '../src/data/schema.ts'
import { conjugate, isUsedForm, type ConjForm } from '../src/lib/conjugate.ts'
import { conjGroupQuestion, conjMcQuestion, conjTypeQuestion, drillAnswer, drillPool, drillable, groupReason } from '../src/lib/conjDrill.ts'
import { stripFurigana } from '../src/lib/furigana.ts'
import { mulberry32 } from '../src/lib/rng.ts'
import { conjugableOf } from '../src/lib/wordClass.ts'

const load = (lv: string): VocabItem[] =>
  z.array(VocabItemSchema).parse(JSON.parse(readFileSync(fileURLToPath(new URL(`../src/data/vocab/${lv}.json`, import.meta.url)), 'utf8')))
const all: VocabItem[] = ['n5', 'n4', 'n3', 'n2', 'n1'].flatMap(load)
const byId = (id: string): VocabItem => {
  const v = all.find((x) => x.id === id)
  if (!v) throw new Error(`no ${id}`)
  return v
}
const cj = (id: string) => {
  const v = byId(id)
  const c = conjugableOf(v, 'verb')
  if (!c) throw new Error(`not conjugable ${id}`)
  return { v, c }
}
const forms = (word: string, reading: string, group: 1 | 2 | 3, form: ConjForm) => {
  const r = conjugate(word, reading, group, form)
  return r ? [r.word, ...r.alt.map((a) => a.word)] : []
}

describe('C-012 forms that do not exist are not built', () => {
  const cases: [string, ConjForm[]][] = [
    ['n5-v-0427', ['passive', 'causative', 'causativePassive', 'imperative', 'prohibitive']], // できる
    ['n5-v-0071', ['passive', 'causative', 'imperative', 'volitional']], // 要る
    ['n4-v-0415', ['passive', 'causative']], // 見える
    ['n4-v-0023', ['passive', 'causative']], // 聞こえる
    ['n4-v-0227', ['potential', 'passive', 'causative']], // くれる
    ['n4-v-0067', ['passive', 'causative']], // いらっしゃる
    ['n4-v-0195', ['passive']], // なさる
    ['n4-v-0488', ['passive']], // くださる
    ['n4-v-0557', ['passive']], // おっしゃる
  ]
  for (const [id, fs] of cases) {
    it(`${id} has no ${fs.join(', ')}`, () => {
      const { v, c } = cj(id)
      for (const f of fs) {
        expect(isUsedForm(c.word, f), `${c.word} ${f}`).toBe(false)
        expect(drillAnswer(c, f), `${c.word} ${f}`).toBeUndefined()
        expect(conjTypeQuestion(v, c, f)).toBeUndefined()
      }
    })
  }
  it('real forms stay', () => {
    const { c } = cj('n5-v-0427')
    expect(drillAnswer(c, 'masu')).toBeDefined()
    expect(drillAnswer(cj('n4-v-0067').c, 'masu')).toBeDefined()
  })
})

describe('C-013 一字漢語 + する verbs accept せられる and さない', () => {
  it('罰する passive accepts 罰せられる', () => {
    const { v, c } = cj('n3-v-1761')
    const q = conjTypeQuestion(v, c, 'passive')!
    expect(q.accept).toContain('罰せられる')
    expect(q.accept).toContain('罰される')
  })
  it('適する negative accepts 適さない', () => {
    const { v, c } = cj('n3-v-1536')
    const q = conjTypeQuestion(v, c, 'nai')!
    expect(q.accept).toContain('適さない')
    expect(q.accept).toContain('適しない')
    expect(forms('適する', 'てきする', 3, 'nakatta')).toContain('適さなかった')
  })
  it('達する passive accepts 達せられる', () => {
    expect(forms('達する', 'たっする', 3, 'passive')).toContain('達せられる')
  })
})

describe('C-014 来る(きたる) is not a verb', () => {
  it('has no verbGroup and is not drilled', () => {
    const v = byId('n1-v-0956')
    expect(v.word).toBe('来る')
    expect(v.reading).toBe('きたる')
    expect(v.verbGroup).toBeUndefined()
    expect(v.pos).toEqual(['adj-pn'])
    expect(drillable(v)).toBeUndefined()
  })
})

describe('C-015 dictionary-form question is not asked when the ます-form is shared', () => {
  const ids = ['n2-v-0841', 'n2-v-1030', 'n5-v-0584', 'n5-v-0136', 'n3-v-0781', 'n4-v-0472', 'n2-v-0408']
  for (const id of ids) {
    it(`${id} has no dict question but keeps others`, () => {
      const { v, c } = cj(id)
      expect(drillAnswer(c, 'dict'), c.word).toBeUndefined()
      expect(conjTypeQuestion(v, c, 'dict')).toBeUndefined()
      expect(drillAnswer(c, 'masu')).toBeDefined()
    })
  }
  it('an ordinary verb still has one', () => {
    expect(drillAnswer(cj('n5-v-0070').c, 'dict')).toBeDefined()
  })
  it('〜ずる verbs do not get the い/え-row reason', () => {
    const { c } = cj('n2-v-0841')
    const reason = groupReason(c)
    expect(reason.en).not.toMatch(/い-row or え-row/)
    expect(reason.en).toMatch(/ず/)
  })
})

describe('C-016 おろす is written 下ろす', () => {
  it('n3-v-0532', () => {
    const v = byId('n3-v-0532')
    expect(v.reading).toBe('おろす')
    expect(v.word).toBe('下ろす')
    expect(forms('下ろす', 'おろす', 1, 'te')).toEqual(['下ろして'])
  })
})

describe('C-017 湿気る is left out of the conjugation drill', () => {
  it('is not drillable and not in the pool', () => {
    const v = byId('n1-v-1154')
    expect(v.word).toBe('湿気る')
    expect(drillable(v)).toBeUndefined()
    expect(drillPool(all).verbs.some((e) => e.v.id === 'n1-v-1154')).toBe(false)
  })
})

describe('C-018 meaning hint, and no question on the group, for kana-only verbs', () => {
  const rng = () => mulberry32(7)
  for (const id of ['n5-v-0070', 'n1-v-1209', 'n1-v-2060']) {
    it(`${id}: hint on the choices, group not asked`, () => {
      const { v, c } = cj(id)
      // いる is 居る and 要る: in kana its group can be argued about, so it is not asked at all.
      expect(conjGroupQuestion(v, c)).toBeUndefined()
      const q = conjMcQuestion(v, c, 'masu', rng())
      expect(q?.hint?.en).toBe(v.meanings.en.join('; '))
      expect(q?.hint?.zhHant).toBe(v.meanings.zhHant.join('；'))
    })
  }
  it('いる (Group 2) is not offered 〜ります / いらない / いって as wrong options', () => {
    const { v, c } = cj('n5-v-0070')
    const bad = ['いります', 'いらない', 'いって', 'いった', 'いろう']
    for (let seed = 1; seed < 60; seed++) {
      for (const f of ['masu', 'nai', 'te', 'ta', 'volitional'] as ConjForm[]) {
        const q = conjMcQuestion(v, c, f, mulberry32(seed))
        if (!q) continue
        const opts = q.options.map((o) => (o.t === 'ja' ? stripFurigana(o.furi) : ''))
        for (const b of bad) expect(opts, `${f} ${seed}`).not.toContain(b)
      }
    }
  })
})
