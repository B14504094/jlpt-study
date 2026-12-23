import { expect, test } from '@playwright/test'
import { openStages } from './path.ts'

// The long topic pages were split (src/data/topicSplits.ts): who finished the old page has finished every part,
// and an old link opens the page that has the section now.
test('a finished Numbers and counters is finished in both parts, and an old link finds its section', { tag: '@live' }, async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('jlpt.progress.v1')) return
    localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant' }, version: 1 }))
    localStorage.setItem('jlpt.progress.v1', JSON.stringify({ state: { done: { 'topic:numbers:N5': { at: 5, score: 90 } } }, version: 3 }))
  })
  await page.goto('./#/path/N5')
  await openStages(page)
  const numbers = page.getByTestId('step-topic:numbers')
  const counters = page.getByTestId('step-topic:counters')
  await expect(numbers).toHaveAttribute('data-complete', 'true')
  await expect(numbers).toContainText('數字與時間')
  await expect(counters).toHaveAttribute('data-complete', 'true')
  await expect(counters).toContainText('量詞')
  await expect(page.getByTestId('step-topic:particles')).toHaveAttribute('data-complete', 'false')

  await page.goto('./#/topic/numbers?level=N5#tsu-counter')
  await expect(page.getByTestId('topic-counters')).toBeVisible()
  await expect(page).toHaveURL(/#\/topic\/counters\?level=N5#tsu-counter$/)
  await expect(page.locator('#tsu-counter')).toBeInViewport()

  // Each part has a drill of its own.
  await page.getByTestId('topic-drill').click()
  await expect(page).toHaveURL(/#\/topic\/counters\/drill\/N5/)
  await expect(page.getByTestId('question')).toBeVisible()
})
