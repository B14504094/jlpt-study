import { expect, test, type Page } from '@playwright/test'
import { openStages } from './path.ts'

// N5's greetings words are vocabulary lesson 37 inside (so saved progress and the other lesson
// numbers stay as they were) but are studied first, so they are shown by name, never as "Lesson 37".
const start = (page: Page, lang: 'en' | 'zh-Hant') =>
  page.addInitScript((lang) => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang }, version: 1 }))
  }, lang)

test('the greetings lesson is named on the path, the lesson list, its page and its practice', async ({ page }) => {
  await start(page, 'zh-Hant')
  await page.goto('./#/path/N5')
  await openStages(page)
  const vocabSteps = page.locator('[data-testid^="step-vocab:"]')
  await expect(vocabSteps.first()).toHaveAttribute('data-testid', 'step-vocab:37')
  // ‧ (U+2027) is the site's middle dot in Chinese text (see wordingProblems).
  await expect(vocabSteps.first()).toContainText('單字 ‧ 打招呼')
  await expect(page.getByTestId('path')).not.toContainText('第 37 課')
  await expect(page.getByTestId('step-vocab:1')).toContainText('單字 第 1 課')

  // The level's lesson list starts with it, marked by a star instead of a number.
  await page.goto('./#/level/N5')
  const first = page.locator('[data-testid^="lesson-"]').first()
  await expect(first).toHaveAttribute('data-testid', 'lesson-37')
  await expect(first).toContainText('打招呼')
  await expect(first).not.toContainText('37')
  await expect(page.locator('[data-testid^="lesson-"]').nth(1)).toHaveAttribute('data-testid', 'lesson-1')

  // Its page and practice keep the old address; the next step is lesson 1. After lesson 36, the last of the words, the path goes on.
  await first.click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('N5 單字・打招呼')
  await expect(page.getByTestId('next-lesson')).toHaveAttribute('href', '#/level/N5/vocab/1')
  await page.goto('./#/practice/N5/vocab/37')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('N5 單字・打招呼')
  await page.goto('./#/level/N5/vocab/36')
  await expect(page.getByTestId('next-lesson')).toHaveAttribute('href', '#/topic/confusables?level=N5')
  await page.goto('./#/level/N5/vocab/1')
  await expect(page.getByRole('link', { name: /上一步/ })).toHaveAttribute('href', '#/level/N5/vocab/37')
})

test('in English the greetings lesson is "Vocabulary · Greetings"', async ({ page }) => {
  await start(page, 'en')
  await page.goto('./#/path/N5')
  await openStages(page)
  await expect(page.getByTestId('step-vocab:37')).toContainText('Vocabulary · Greetings')
  await page.goto('./#/level/N5/vocab/37')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('N5 vocabulary · Greetings')
})
