import { expect, test, type Page } from '@playwright/test'
import topics from '../src/data/topics.json' with { type: 'json' }

// Bug hunt, December 2026. In Firefox at 375 px, topic pages ran up to 151 px past the screen: short
// Japanese words were kept on one line with white-space: nowrap, and Firefox did not move them to the
// next line. On a 320 px iPhone SE the N5 guide's score table was 2 px too wide. Run with
// E2E_BROWSERS=all to check Chromium, WebKit and Firefox.
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en' }, version: 1 }))
  })
})

test('no topic page scrolls sideways on a phone', async ({ page }) => {
  test.setTimeout(240_000)
  const bad: string[] = []
  for (const t of topics) {
    for (const level of ['N5', 'N3', 'N1']) {
      await page.goto(`./#/topic/${t.id}?level=${level}`)
      await expect(page.locator('main h1').first()).toBeVisible()
      await page.waitForLoadState('networkidle')
      const px = await overflow(page)
      if (px > 0) bad.push(`${t.id} ${level}: ${px} px`)
    }
  }
  expect(bad).toEqual([])
})

test('the test guides fit a 320 px screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  for (const level of ['N5', 'N3', 'N1']) {
    await page.goto(`./#/guide/${level}`)
    await expect(page.getByTestId('guide-scoring')).toBeVisible()
    expect(await overflow(page), level).toBeLessThanOrEqual(0)
  }
})
