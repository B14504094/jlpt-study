import { readFileSync } from 'node:fs'
import en from '../src/i18n/en.json' with { type: 'json' }
import zh from '../src/i18n/zh-Hant.json' with { type: 'json' }
import type { Locator } from '@playwright/test'
import { expect, test, type Page } from './test.ts'

// A long mistakes list: all 1,200 rows were drawn at once (47,000 elements, seconds on a phone). Now the 30 newest, and 30
// more with each press of the button. Nothing is deleted.

const words = { en, 'zh-Hant': zh }
const wordsOf = ['n5', 'n4', 'n3'].flatMap((l) => (JSON.parse(readFileSync(`src/data/vocab/${l}.json`, 'utf8')) as { id: string; word: string }[])).slice(0, 1200)
const ids = wordsOf.map((v) => v.id)
/** The text of an element without the readings over its kanji. */
const plain = (el: Locator) =>
  el.evaluate((e) => {
    const copy = e.cloneNode(true) as Element
    copy.querySelectorAll('rt, rp').forEach((x) => x.remove())
    return (copy.textContent ?? '').replace(/\s/g, '')
  })
/** The first word is the oldest mistake, the last one the newest. */
const start = (page: Page, n: number, settings: object = {}) =>
  page.addInitScript(
    ([ids, settings]) => {
      if (localStorage.getItem('jlpt.settings.v1')) return
      localStorage.setItem('jlpt.settings.v1', settings)
      const mistakes = Object.fromEntries((JSON.parse(ids) as string[]).map((id, i) => [id, { n: 1, at: 1000 + i }]))
      localStorage.setItem('jlpt.progress.v1', JSON.stringify({ state: { cards: {}, mistakes }, version: 2 }))
    },
    [JSON.stringify(ids.slice(0, n)), JSON.stringify({ state: { lang: 'zh-Hant', reader: 'other', ...settings }, version: 1 })] as const,
  )
const rows = (page: Page) => page.getByTestId('mistakes-list').locator(':scope > li')
const saved = (page: Page) => page.evaluate(() => Object.keys((JSON.parse(localStorage.getItem('jlpt.progress.v1')!) as { state: { mistakes: object } }).state.mistakes).length)

for (const [lang, theme, size] of [
  ['zh-Hant', 'light', { width: 360, height: 640 }],
  ['en', 'dark', { width: 1452, height: 900 }],
] as const)
  test(`1,200 mistakes (${lang}): the 30 newest, then 30 more; nothing is deleted`, async ({ page }) => {
    await page.setViewportSize(size)
    await start(page, 1200, { lang, theme })
    await page.goto('./#/mistakes')
    await expect(rows(page)).toHaveCount(30)
    expect(await page.evaluate(() => document.querySelectorAll('*').length)).toBeLessThan(3000)
    // The newest first.
    const at = (i: number) => plain(rows(page).nth(i))
    expect(await at(0)).toContain(wordsOf[1199].word)
    expect(await at(29)).toContain(wordsOf[1170].word)

    const more = page.getByTestId('mistakes-more')
    await expect(more).toHaveText(words[lang]['mistakes.more'].replace('{n}', '30'))
    await more.scrollIntoViewIfNeeded()
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/8-more-${size.width}.png` })
    await more.click()
    await expect(rows(page)).toHaveCount(60)
    expect(await at(30)).toContain(wordsOf[1169].word)
    // The keyboard goes on with the first of the new ones.
    await expect.poll(() => rows(page).nth(30).evaluate((li) => li.contains(document.activeElement))).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    expect(await saved(page)).toBe(1200)
  })

test('to the end of the list, and short lists have no button', async ({ page }) => {
  await start(page, 45)
  await page.goto('./#/mistakes')
  await expect(rows(page)).toHaveCount(30)
  await expect(page.getByTestId('mistakes-more')).toHaveText('再顯示 15 個')
  // Removing one of the 30 brings the next one up; the others stay.
  await rows(page).first().getByRole('button', { name: zh['mistakes.remove'] }).click()
  await expect(rows(page)).toHaveCount(30)
  expect(await saved(page)).toBe(44)
  await page.getByTestId('mistakes-more').click()
  await expect(rows(page)).toHaveCount(44)
  await expect(page.getByTestId('mistakes-more')).toHaveCount(0)
})

test('the practice of the mistakes still takes from the whole list', async ({ page }) => {
  await start(page, 200)
  await page.goto('./#/mistakes')
  await page.getByTestId('mistakes-practice').click()
  await expect(page.getByTestId('question')).toBeVisible()
  expect(await saved(page)).toBe(200)
})
