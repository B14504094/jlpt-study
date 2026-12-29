import { describe, expect, it } from 'vitest'
import en from '../src/i18n/en.json'
import zhHant from '../src/i18n/zh-Hant.json'
import { LEVELS, POS, TAGS } from '../src/data/schema.ts'
import { detectLang, translate } from '../src/i18n/index.ts'
import { buildExport, parseExport } from '../src/lib/backup.ts'
import { SECTIONS } from '../src/lib/types.ts'
import { buildSearchIndex, search } from '../src/lib/search.ts'
import { review } from '../src/lib/srs.ts'
import { EMPTY_PROGRESS, type ProgressState } from '../src/store/progress.ts'
import { DEFAULT_SETTINGS, mergeSaved } from '../src/store/settings.ts'
import { nonTraditionalChars } from '../scripts/lib/hanzi.ts'
import { n5 } from './helpers.ts'

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort()

describe('interface strings', () => {
  const enKeys = Object.keys(en).sort()
  const zhKeys = Object.keys(zhHant).sort()

  it('has the same keys in English and Traditional Chinese', () => {
    expect(zhKeys).toEqual(enKeys)
  })

  it('has no empty strings and the same placeholders in both languages', () => {
    for (const key of enKeys) {
      const e = (en as Record<string, string>)[key]
      const z = (zhHant as Record<string, string>)[key]
      expect(e.trim(), key).not.toBe('')
      expect(z.trim(), key).not.toBe('')
      expect(placeholders(z), key).toEqual(placeholders(e))
    }
  })

  it('uses no Simplified characters in the Chinese interface', () => {
    for (const [key, value] of Object.entries(zhHant)) {
      // Japanese labels (kana headings, the word 日本語) are not Chinese text.
      if (key === 'app.japanese' || key === 'q.type.placeholder') continue
      expect(nonTraditionalChars(value.replace(/「[^」]*」/g, '')), key).toEqual([])
    }
  })

  it('has a label for every part of speech, tag, section, level and badge', () => {
    for (const p of POS) expect(enKeys).toContain(`pos.${p}`)
    for (const t of TAGS) expect(enKeys).toContain(`tag.${t}`)
    for (const s of SECTIONS) expect(enKeys).toContain(`section.${s}`)
    for (const l of LEVELS) {
      expect(enKeys).toContain(`level.desc.${l}`)
      expect(enKeys).toContain(`badge.${l}`)
    }
  })

  it('fills in variables', () => {
    expect(translate('en', 'common.lesson', { n: 3 })).toBe('Lesson 3')
    expect(translate('zh-Hant', 'path.progress', { n: 5, m: 20 })).toContain('5')
    expect(translate('en', 'common.lesson')).toBe('Lesson {n}')
  })

  it('preselects Traditional Chinese only for Traditional Chinese browsers', () => {
    expect(detectLang(['zh-TW', 'en-US'])).toBe('zh-Hant')
    expect(detectLang(['zh-HK'])).toBe('zh-Hant')
    expect(detectLang(['zh-Hant-TW'])).toBe('zh-Hant')
    expect(detectLang(['zh-CN', 'zh-TW'])).toBe('en')
    expect(detectLang(['en-GB', 'zh-TW'])).toBe('en')
    expect(detectLang(['ja-JP'])).toBe('en')
    expect(detectLang([])).toBe('en')
  })

  it('treats a saved language it does not have as not chosen, and never fails to translate', () => {
    const current = DEFAULT_SETTINGS
    expect(mergeSaved({ lang: 'zhHant', furigana: 'hidden' }, current)).toMatchObject({ lang: null, furigana: 'hidden' })
    expect(mergeSaved({ lang: 'zh-Hant' }, current)).toMatchObject({ lang: 'zh-Hant' })
    expect(mergeSaved(undefined, current)).toMatchObject({ lang: null })
    expect(translate('zhHant' as 'en', 'common.lesson', { n: 2 })).toBe('Lesson 2')
  })
})

describe('progress export and import', () => {
  const progress: ProgressState = {
    ...EMPTY_PROGRESS,
    cards: { 'n5-v-0001': review(undefined, 4, 20_000), 'n5-g-001': review(undefined, 1, 20_000) },
    mistakes: { 'n5-g-001': { n: 2, at: 1_700_000_000_000 } },
    days: { '2026-12-05': 12 },
    checkpoints: { N5: { best: 82, passed: true, attempts: 2, at: 1_700_000_000_000 } },
    unlocked: ['N5', 'N4'],
  }

  it('round-trips through JSON', () => {
    const file = buildExport(progress, { ...DEFAULT_SETTINGS, lang: 'zh-Hant' }, new Date('2026-12-05T10:00:00Z'))
    const parsed = parseExport(JSON.stringify(file))
    expect(parsed?.progress).toEqual(progress)
    expect(parsed?.settings?.lang).toBe('zh-Hant')
    expect(parsed?.exportedAt).toBe('2026-12-05T10:00:00.000Z')
  })

  it('rejects files that are not a progress export', () => {
    expect(parseExport('not json')).toBeUndefined()
    expect(parseExport('{}')).toBeUndefined()
    expect(parseExport(JSON.stringify({ app: 'other', version: 1, exportedAt: '', progress }))).toBeUndefined()
    const broken = { ...buildExport(progress, DEFAULT_SETTINGS), progress: { ...progress, unlocked: ['N9'] } }
    expect(parseExport(JSON.stringify(broken))).toBeUndefined()
  })
})

describe('search', () => {
  const index = buildSearchIndex(n5.vocab, n5.grammar)
  const words = (q: string) => search(index, q).vocab.map((v) => v.text)

  it('finds a word by kanji, kana, romaji, English and Chinese', () => {
    for (const q of ['食べる', 'たべる', 'タベル', 'taberu', 'eat', '吃']) expect(words(q), q).toContain('食べる')
  })

  it('puts exact matches first', () => {
    expect(words('みず')[0]).toBe('水')
    expect(words('water')[0]).toBe('水')
    expect(words('mizu')[0]).toBe('水')
  })

  it('finds katakana words from hiragana or romaji', () => {
    expect(words('てれび')).toContain('テレビ')
    expect(words('terebi')).toContain('テレビ')
  })

  it('finds grammar by pattern or meaning', () => {
    const r = search(index, 'てください')
    expect(r.grammar.length).toBeGreaterThan(0)
    expect(r.grammar[0].text).toContain('てください')
    expect(search(index, 'please').grammar.length).toBeGreaterThan(0)
  })

  it('returns nothing for an empty or unknown query and caps long result lists', () => {
    expect(search(index, '   ')).toEqual({ vocab: [], grammar: [], kanji: [], topics: [], order: [], forms: new Map(), more: false })
    expect(search(index, 'zzzzqqq').vocab).toEqual([])
    const many = search(index, 'い', 10)
    expect(many.vocab).toHaveLength(10)
    expect(many.more).toBe(true)
  })
})
