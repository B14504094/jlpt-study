import en from '../src/i18n/en.json' with { type: 'json' }
import zh from '../src/i18n/zh-Hant.json' with { type: 'json' }
import type { Locator } from '@playwright/test'
import { expect, test, type Page } from './test.ts'

// What stands first in the search: the best match, then the easier level; and a form of a verb or an adjective finds the
// word, with a line that says which form it is.

const words = { en, 'zh-Hant': zh }
const start = (page: Page, lang: string, theme = 'light') =>
  page.addInitScript(([lang, theme]) => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang, reader: lang === 'en' ? 'other' : 'chinese', theme }, version: 1 })), [lang, theme] as const)
const results = (page: Page) => page.getByTestId('search-results')
async function search(page: Page, q: string) {
  await page.getByRole('searchbox').fill(q)
  await expect(results(page)).toBeVisible()
}
/** The text of an element without the readings over its kanji. */
const plain = (el: Locator) =>
  el.evaluate((e) => {
    const copy = e.cloneNode(true) as Element
    copy.querySelectorAll('rt, rp').forEach((x) => x.remove())
    return (copy.textContent ?? '').replace(/\s/g, '')
  })
/** The first result on the page, of any section. */
const first = (page: Page) => results(page).locator('.item-rows > div').first()

test('an exact meaning stands first, the easier level first, also across the sections', async ({ page }) => {
  await start(page, 'zh-Hant')
  await page.goto('./#/search')
  for (const [q, word] of [
    ['吃', '食べる'],
    ['因為', 'から'],
    ['學校', '学校'],
    ['水', '水'],
    ['きのう', '昨日'],
    ['water', '水'],
    ['taberu', '食べる'],
  ] as const) {
    await search(page, q)
    await expect(async () => expect((await plain(first(page))).replace(/^〜/, '').slice(0, word.length), q).toBe(word)).toPass({ timeout: 6000 })
  }
})

for (const [lang, theme, size] of [
  ['zh-Hant', 'light', { width: 360, height: 640 }],
  ['en', 'dark', { width: 1452, height: 900 }],
] as const)
  test(`forms of verbs and adjectives (${lang})`, async ({ page }) => {
    await page.setViewportSize(size)
    await start(page, lang, theme)
    await page.goto('./#/search')
    const t = words[lang]
    const named = (ja: string, name: string) => t['search.form.name'].replace('{ja}', ja).replace('{name}', name)
    const line = (q: string, word: string, forms: string, plus = false) => t[plus ? 'search.form.with' : 'search.form'].replace('{q}', q).replace('{word}', word).replace('{forms}', forms)
    for (const [q, word, said] of [
      ['食べました', '食べる', line('食べました', '食べる', named('ます形', t['conj.ending.mashita']))],
      ['たべます', '食べる', undefined],
      ['行って', '行く', line('行って', '行く', named('て形', t['conj.form.te']))],
      ['たかくない', '高い', undefined],
      ['tabemashita', '食べる', undefined],
      ['食べたい', '食べる', line('食べたい', '食べる', named('〜たい', t['search.form.tai']), true)],
    ] as const) {
      await search(page, q)
      const form = page.getByTestId('search-form').first()
      await expect(form, q).toContainText(word)
      if (said) await expect(form).toHaveText(said)
      await expect(async () => expect(await plain(first(page)), q).toContain(word)).toPass({ timeout: 6000 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
      // The name of the form (「ます形（禮貌體過去）」) is not broken over two lines.
      expect(await form.locator('.whitespace-nowrap').evaluateAll((els) => els.every((e) => e.getClientRects().length === 1)), q).toBe(true)
      if (process.env.SHOTS && q === '食べました') await page.screenshot({ path: `${process.env.SHOTS}/3-form-${size.width}.png` })
    }
    // The dictionary form itself needs no such line.
    await search(page, '食べる')
    await expect(page.getByTestId('search-form')).toHaveCount(0)
  })
