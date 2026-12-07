import { expect, test } from '@playwright/test'

// Second review, part 2 (LIVE2-003): 生ずる is a 〜ずる verb of the する class, not an ichidan (Group 2) verb,
// and the note about 〜ずる verbs is printed once on its page, not above and again below the table.
test('生ずる: する class, and its exception note is printed once', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en', unlockAll: true }, version: 1 }))
  })
  await page.goto('./#/word/n2-v-0804')
  const word = page.getByTestId('word-page')
  await expect(word).toBeVisible()
  await expect(page.getByTestId('word-group')).toContainText('Group 3')
  await expect(word).not.toContainText(/ichidan|Group 2/)
  await expect(page.getByTestId('conj-table').locator('tr[data-form]')).toHaveCount(15)
  await expect(word.getByText(/Exception: verbs in 〜ずる/)).toHaveCount(1)
  // The note above the table carries the ※ that the marked forms point to.
  await expect(page.getByTestId('word-group-reason')).toContainText('※')
  await expect(page.getByTestId('word-group-reason')).toContainText('Exception: verbs in 〜ずる')

  // A verb with an ordinary group reason keeps its exception note under the table (行く → 行って).
  await page.goto('./#/word/n5-v-0048')
  await expect(page.getByTestId('word-group')).toContainText('Group 1')
  await expect(page.getByTestId('word-group-reason')).not.toContainText('※')
  await expect(page.getByTestId('conj-table')).toContainText('Exception')
})
