import { expect, test, type Page } from '@playwright/test'

/** The first page of the tests, the placement test and the exam guide. */
async function open(page: Page, url: string, lang: 'en' | 'zh-Hant') {
  await page.addInitScript((lang) => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang, reader: 'chinese' }, version: 1 })), lang)
  await page.goto(url)
}

// The list of question types filled the screen of a phone: the button that starts the test was a screen further down.
for (const lang of ['zh-Hant', 'en'] as const)
  test(`the button that starts a test is in sight on a phone (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 })
    for (const [url, id] of [
      ['checkpoint/N5', 'checkpoint-start'],
      ['mock/N5', 'mock-start'],
      ['mock/N1', 'mock-start'],
    ]) {
      await open(page, `./#/${url}`, lang)
      const button = page.getByTestId(id)
      await expect(button).toBeVisible()
      const box = (await button.boundingBox())!
      const nav = (await page.locator('nav').last().boundingBox())!
      expect(box.y, url).toBeGreaterThan(0)
      expect(box.y + box.height, url).toBeLessThanOrEqual(nav.y)
      // The text above can still be scrolled out from under the bar.
      await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
      const plan = page.getByTestId(url.startsWith('mock') ? 'mock-plan' : 'checkpoint-sections')
      expect((await plan.boundingBox())!.y + (await plan.boundingBox())!.height, url).toBeLessThan((await button.boundingBox())!.y)
    }
  })

test('in the guide no line starts with a separator', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 })
  await open(page, './#/guide/N5', 'zh-Hant')
  const links = page.getByTestId('guide-sources').locator('li')
  await expect(links.first()).toBeVisible()
  expect((await links.allTextContents()).filter((x) => /[·‧]/.test(x))).toEqual([])
})

test('the placement test does not offer to unlock N5, which is always open', async ({ page }) => {
  await open(page, './#/placement', 'zh-Hant')
  await page.getByRole('button', { name: '開始', exact: true }).click()
  await expect(page.getByTestId('question')).toBeVisible()
  page.once('dialog', (d) => d.accept())
  await page.getByTestId('test-list').click()
  await page.getByTestId('finish-early').click()
  await expect(page.getByTestId('placement-apply')).toHaveText('從 N5 開始')
  await page.getByTestId('placement-apply').click()
  await expect(page).toHaveURL(/#\/level\/N5$/)
})
