import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import zh from '../src/i18n/zh-Hant.json' with { type: 'json' }

// Words people no longer say (看護婦, 汽車 …) stand in a list of their own with what is said now: nothing asks them.

const card = { ef: 2.5, iv: 1, reps: 1, due: 0, lapses: 0 }
async function start(page: Page, lang: 'zh-Hant' | 'en' = 'zh-Hant', progress: object = {}) {
  await page.addInitScript(
    ([l, p]) => {
      localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: l, reader: 'chinese', unlockAll: true }, version: 1 }))
      localStorage.setItem('jlpt.progress.v1', JSON.stringify({ state: p, version: 1 }))
    },
    [lang, progress] as const,
  )
}

test('the level page leads to its older words, each with what people say now', async ({ page }) => {
  await start(page)
  await page.goto('./#/level/N4?tab=vocab')
  await page.getByTestId('old-words-link').click()
  await expect(page).toHaveURL(/#\/level\/N4\/old$/)
  await expect(page.locator('main h1')).toContainText(zh['old.pageTitle'].replace('{level}', 'N4'))
  await expect(page.getByTestId('old-words-page').locator('.entry')).toHaveCount(5)
  const nurse = page.locator('#n4-v-0619')
  await expect(nurse.getByTestId('old-note')).toContainText(/看(かん)?護(ご)?師(し)?/)
  // No lesson to practise here.
  await expect(page.getByTestId('practice')).toHaveCount(0)
})

test('an older word has its page, back to the list, with nothing to practise', async ({ page }) => {
  await start(page, 'en')
  await page.goto('./#/word/n4-v-0619')
  await expect(page.getByTestId('old-note')).toBeVisible()
  await expect(page.getByTestId('practice')).toHaveCount(0)
  await expect(page.locator('main a[href="#/level/N4/old"]').first()).toBeVisible()
})

test('a saved card or mistake of an older word is kept, but never asked or counted', async ({ page }) => {
  await start(page, 'en', { cards: { 'n4-v-0619': card }, mistakes: { 'n4-v-0619': { n: 2, at: 1 } } })
  await page.goto('./#/review')
  await expect(page.getByText(en['review.none'])).toBeVisible()
  await page.goto('./#/mistakes')
  await expect(page.getByTestId('mistakes-none')).toBeVisible()
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('jlpt.progress.v1')!).state)
  expect(Object.keys(kept.cards)).toEqual(['n4-v-0619'])
  expect(Object.keys(kept.mistakes)).toEqual(['n4-v-0619'])
})

test('Search still finds an older word', async ({ page }) => {
  await start(page, 'en')
  await page.goto('./#/search?q=%E7%9C%8B%E8%AD%B7%E5%A9%A6')
  await expect(page.getByTestId('search-vocab')).toContainText(/看(かん)?護(ご)?婦(ふ)?/)
})
