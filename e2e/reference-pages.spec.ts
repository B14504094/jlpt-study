import { expect, test } from '@playwright/test'

/** The pages to look things up in: topics, conjugation. */
const settings = (lang: 'en' | 'zh-Hant') => [
  { key: 'jlpt.settings.v1', value: JSON.stringify({ state: { lang, reader: 'chinese' }, version: 1 }) },
]
async function open(page: import('@playwright/test').Page, url: string, lang: 'en' | 'zh-Hant' = 'en') {
  await page.addInitScript((items) => items.forEach((i) => localStorage.setItem(i.key, i.value)), settings(lang))
  await page.goto(url)
}

// Smooth scrolling took up to a second on these long pages, and longer than the 200 ms any motion here may take;
// it also ignored the setting for less motion.
test('a link to a part of the page arrives at once', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 })
  await open(page, './#/conjugation')
  await expect(page.locator('#conj-irregular')).toBeAttached()
  const top = await page.evaluate(() => {
    document.querySelector('#conj-irregular')!.scrollIntoView()
    return document.querySelector('#conj-irregular')!.getBoundingClientRect().top
  })
  expect(top).toBeLessThan(120)

  await page.goto('./#/topic/particles?level=N5')
  const link = page.locator('.topic-contents a').nth(3)
  await expect(link).toBeVisible()
  await link.click()
  expect(await page.locator('.page-part').nth(3).evaluate((e) => e.getBoundingClientRect().top)).toBeLessThan(120)
})

test('a topic says its name once: in Chinese only the reading follows a name written the same way', async ({ page }) => {
  await open(page, './#/topic/particles?level=N5', 'zh-Hant')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('助詞')
  await expect(page.locator('h1').locator('xpath=../following-sibling::p[1]')).toHaveText('じょし')
})

test('the window of a kana shows the kana larger than its romaji', async ({ page }) => {
  await open(page, './#/kana')
  await page.getByTestId('kana-し').click()
  const size = (text: string) => page.getByTestId('kana-detail').locator('h2').getByText(text, { exact: true }).evaluate((e) => parseFloat(getComputedStyle(e).fontSize))
  expect(await size('し')).toBeGreaterThan(await size('shi'))
})
