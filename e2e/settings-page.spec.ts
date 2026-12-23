import { expect, test } from '@playwright/test'

test('Settings: export, import and reset are alike, each as wide as its words; only a main action is wider', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.addInitScript(() => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader: 'chinese' }, version: 1 })))
  await page.goto('./#/settings')
  const widths = await page
    .getByTestId('export')
    .locator('xpath=..')
    .locator(':scope > *')
    .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width))
  expect(widths.length).toBeGreaterThanOrEqual(3)
  // All three labels have four characters.
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(2)
})
