import { expect, test, type Page } from '@playwright/test'

// ★ questions: the four boxes and the 「。」 after them stand on one middle line, on a computer and on a phone. The mark is
// taller than the boxes, so without that the boxes stuck to the top of the row and seemed to float above the sentence.

const QUIZ = './#/quiz/take/7?src=grammar:N5:1,grammar:N5:4,grammar:N4:2&types=order&n=8&order=mixed&mode=practice&seed=7'

/** The middle of every box and of the mark, from the top of the window; null when no mark follows the boxes. */
const middles = (page: Page) =>
  page.locator('.slots').evaluate((row) => {
    const mid = (e: Element) => {
      const r = e.getBoundingClientRect()
      return (r.top + r.bottom) / 2
    }
    const mark = row.querySelector(':scope > :not(.slot)')
    return mark ? { mark: mid(mark), boxes: [...row.querySelectorAll('.slot')].map(mid) } : null
  })

for (const [name, viewport] of [
  ['computer', { width: 1280, height: 800 }],
  ['phone', { width: 390, height: 664 }],
] as const) {
  test(`★ boxes stand on the same line as the 「。」 after them, on a ${name} @live`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.addInitScript(() => {
      if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant' }, version: 1 }))
    })
    await page.goto(QUIZ)
    await page.getByTestId('quiz-begin').click()
    await page.evaluate(() => document.fonts.ready)
    let seen = 0
    for (let i = 0; i < 8; i++) {
      await expect(page.getByTestId('question')).toHaveAttribute('data-type', 'order')
      await expect(page.locator('.slot')).toHaveCount(4)
      const at = await middles(page)
      if (at) {
        seen++
        for (const box of at.boxes) expect(Math.abs(box - at.mark), `question ${i + 1}: a box and the mark`).toBeLessThanOrEqual(4)
      }
      await page.keyboard.press('1')
      await expect(page.getByTestId('feedback')).toBeVisible()
      await page.keyboard.press('Enter')
    }
    // Most of these sentences end right after the boxes; without one the test would say nothing.
    expect(seen).toBeGreaterThan(2)
  })
}
