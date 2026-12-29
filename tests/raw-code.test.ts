// The code of furigana ({漢字|かんじ}) is for the page, never for the learner. In Chinese text it is drawn only inside 「」.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LangText } from '../src/components/Loc.tsx'
import { allQuoteProblems, quoteProblems } from '../scripts/lib/checks.ts'
import { DATA, allJson, readJson } from '../scripts/lib/paths.ts'

const text = (lang: 'en' | 'zh-Hant', s: string) =>
  renderToStaticMarkup(createElement(LangText, { lang, children: s }))
    .replace(/<rt[^>]*>.*?<\/rt>/g, '')
    .replace(/<[^>]+>/g, '')
// (An English notice has | between the cells of its table, which the page draws as a table.)
const CODE = { en: /[{}]/, 'zh-Hant': /[{}|]/ }

describe('npm run validate finds code that would be shown', () => {
  it.each([
    ['山田先去{二階|にかい}，那裡是旅遊書。', /outside/],
    ['「てからでないと」{接|せつ}否定句', /outside/],
    ['「二階|にかい」和|', /outside/],
    ['先去「{二階|にかい}，那裡是旅遊書。', /pairs/],
    ['先去{二階|にかい}」。', /pairs/],
    ['「「二階」', /pairs/],
  ])('%s', (s, why) => {
    expect(quoteProblems('why', s).join('\n')).toMatch(why)
    // Wherever the text stands in a file, with its place in the message.
    expect(allQuoteProblems({ dialogues: [{ id: 'n5-t-022', why: { en: 'fine', zhHant: s } }] })[0]).toContain('dialogues[n5-t-022].why.zhHant')
  })

  it.each(['山田先去「{二階|にかい}」，那裡是旅遊書。', '『只要…就…』用「ます」形＋「さえすれば」', '「{本|ほん}」「{木|き}」', ''])('nothing wrong with %s', (s) => expect(quoteProblems('why', s)).toEqual([]))

  it('Japanese and English fields are other rules', () => expect(allQuoteProblems({ ja: '{本|ほん}', en: '{本|ほん}「' })).toEqual([]))
})

describe('the page never shows the code', () => {
  it.each([
    ['zh-Hant', '山田先去{二階|にかい}，那裡是「{旅行|りょこう}」書。', '山田先去二階，那裡是「旅行」書。'],
    ['zh-Hant', '{金曜日|きんようび}', '金曜日'],
    ['zh-Hant', '先去「{二階|にかい}，那裡', '先去「二階，那裡'],
    ['en', 'Yamada starts from {二階|にかい}.', 'Yamada starts from 二階.'],
  ] as const)('%s %s', (lang, s, want) => expect(text(lang, s)).toBe(want))

  it('for every text of the course, in both languages', () => {
    const texts = { en: new Set<string>(), 'zh-Hant': new Set<string>() }
    const collect = (v: unknown, lang?: 'en' | 'zh-Hant') => {
      if (typeof v === 'string') lang && /[{}|「」]/.test(v) && texts[lang].add(v)
      else if (Array.isArray(v)) v.forEach((x) => collect(x, lang))
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) collect(x, k === 'en' ? 'en' : /^zh/i.test(k) ? 'zh-Hant' : lang)
    }
    for (const file of allJson(DATA)) collect(readJson(file))
    expect(texts['zh-Hant'].size).toBeGreaterThan(5000)
    expect(texts.en.size).toBeGreaterThan(2000)
    const shown = (['en', 'zh-Hant'] as const).flatMap((lang) => [...texts[lang]].filter((s) => CODE[lang].test(text(lang, s))).map((s) => `${lang} ${s}`))
    expect(shown).toEqual([])
  })
})
