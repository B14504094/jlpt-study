import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }

// BUGS.md B-18 (romaji of a particle は / へ / を) and B-19 (kana drill choices with no kana).

async function setup(page: Page, romaji: boolean) {
  await page.addInitScript((romaji) => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en', romaji }, version: 1 }))
  }, romaji)
}

test('with romaji on, a particle は / を under a word reads wa / o', { tag: '@live' }, async ({ page }) => {
  await setup(page, true)
  for (const [id, want] of [
    ['n5-v-0714', 'konnichiwa'], // こんにちは
    ['n3-v-0061', 'jitsuwa'], // 実は
    ['n2-v-0461', 'kiotsukeru'], // 気を付ける
  ]) {
    await page.goto(`./#/word/${id}`)
    await expect(page.getByText(want, { exact: true }).first()).toBeVisible()
  }
  // Search finds the word by the romaji shown
  await page.goto('./#/search')
  await page.getByTestId('search-input').fill('konnichiwa')
  await expect(page.getByRole('heading', { name: en['search.vocab'] })).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('main')).toContainText('こんにちは')
})

test('the kana chart still writes は as ha', async ({ page }) => {
  await setup(page, true)
  await page.goto('./#/kana')
  await expect(page.getByTestId('kana-は')).toContainText('ha')
  await expect(page.getByTestId('kana-へ')).toContainText('he')
})

test('the kana drill cannot start with choices that have no kana', async ({ page }) => {
  await setup(page, false)
  await page.goto('./#/kana/drill')
  const start = page.getByTestId('kana-drill-start')
  await expect(start).toBeEnabled()
  // Hiragana with only the extended sounds (which are katakana only)
  await page.getByRole('button', { name: /Basic|清音/ }).first().click()
  await page.getByRole('button', { name: /Extended|特殊/ }).first().click()
  await expect(start).toBeDisabled()
  await expect(page.getByTestId('kana-drill-empty')).toHaveText(en['kana.drill.empty'])
  // Katakana has them
  await page.getByRole('radio', { name: en['kana.katakana'] }).click()
  await expect(start).toBeEnabled()
  await expect(page.getByTestId('kana-drill-empty')).toHaveCount(0)
  // but they cannot be typed one by one
  await page.getByRole('radio', { name: en['kana.mode.type'] }).click()
  await expect(start).toBeDisabled()
  // no group at all
  await page.getByRole('button', { name: /Extended|特殊/ }).first().click()
  await expect(page.getByTestId('kana-drill-empty')).toHaveText(en['kana.drill.noGroup'])
})
