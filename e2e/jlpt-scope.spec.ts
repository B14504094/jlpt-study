import { expect, test, type Page } from '@playwright/test'

// 題型範圍: a custom quiz of only the JLPT's own question types, the same choice in Settings for lesson practice
// and path reviews, and Test mode taking typed answers and checking them at the end.
const start = (page: Page, lang: 'en' | 'zh-Hant', extra: Record<string, unknown> = {}) =>
  page.addInitScript(
    ({ lang, extra }) => {
      if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang, ...extra }, version: 1 }))
    },
    { lang, extra },
  )

async function pick(page: Page, keys: string[]) {
  for (const key of keys) {
    const level = key.split(':')[1]
    await page.getByRole('radiogroup', { name: /Level|級別/ }).getByRole('radio', { name: new RegExp(`^${level}`) }).click()
    const chip = page.getByTestId(`src-${key}`)
    await chip.click()
    await expect(chip).toHaveAttribute('aria-pressed', 'true')
  }
}

const JLPT = ['kanjiReading', 'kanjiWriting', 'context', 'synonym', 'grammarFill', 'order', 'reading', 'listening', 'reply']

test('a JLPT-only quiz: the scope ticks the exam types, the test asks only them, the score lists only them', { tag: '@live' }, async ({ page }) => {
  await start(page, 'zh-Hant')
  await page.goto('./#/quiz?level=N5')
  await pick(page, ['vocab:N5:30', 'vocab:N5:31', 'grammar:N5:5'])

  // Two groups of boxes; choosing 只有 JLPT 題型 ticks exactly the first.
  await expect(page.getByTestId('types-jlpt').getByRole('heading', { name: 'JLPT 題型' })).toBeVisible()
  await expect(page.getByTestId('types-other').getByRole('heading', { name: '其他練習題型' })).toBeVisible()
  const scope = page.getByRole('radiogroup', { name: '題型範圍' })
  await expect(scope.getByRole('radio', { name: '所有題型' })).toHaveAttribute('aria-checked', 'true')
  await scope.getByRole('radio', { name: '只有 JLPT 題型' }).click()
  await expect(scope.getByRole('radio', { name: '只有 JLPT 題型' })).toHaveAttribute('aria-checked', 'true')
  for (const box of await page.getByTestId('types-jlpt').getByRole('checkbox').all()) await expect(box).toBeChecked()
  for (const box of await page.getByTestId('types-other').getByRole('checkbox').all()) await expect(box).not.toBeChecked()
  await expect(page.getByTestId('type-kanjiReading')).toBeChecked()
  await expect(page.getByTestId('type-meaning')).not.toBeChecked()

  // A box can still be changed: the scope then shows neither choice; choosing again restores the ticks.
  await page.getByTestId('type-context').uncheck()
  await expect(scope.getByRole('radio', { name: '只有 JLPT 題型' })).toHaveAttribute('aria-checked', 'false')
  await scope.getByRole('radio', { name: '只有 JLPT 題型' }).click()
  await expect(page.getByTestId('type-context')).toBeChecked()

  await page.getByRole('radiogroup', { name: '模式' }).getByRole('radio', { name: '測驗' }).click()
  await page.getByRole('radiogroup', { name: '題數' }).getByRole('radio', { name: '10', exact: true }).click()
  await expect(page.getByTestId('scope-short')).toHaveCount(0)
  await page.getByTestId('quiz-start').click()

  await expect(page.getByTestId('test')).toBeVisible()
  for (let i = 0; i < 10; i++) {
    const q = page.getByTestId('question')
    await expect(q).toHaveAttribute('data-kind', /^(mc|order)$/)
    await q.getByTestId('option-0').click()
    if (i < 9) await page.getByTestId('test-next').click()
  }
  await page.getByTestId('finish').click()
  await expect(page.getByTestId('quiz-score')).toBeVisible()
  const byType = await page.locator('[data-testid^="by-type-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.slice('by-type-'.length)))
  expect(byType.length).toBeGreaterThan(0)
  for (const t of byType) expect(JLPT).toContain(t)
})

test('an early N5 lesson has few exam-format questions: the builder says so and suggests widening', async ({ page }) => {
  await start(page, 'en')
  await page.goto('./#/quiz?level=N5')
  await pick(page, ['vocab:N5:1'])
  await page.getByRole('radiogroup', { name: 'Question types used' }).getByRole('radio', { name: 'JLPT types only' }).click()
  await page.getByRole('radiogroup', { name: 'Number of questions' }).getByRole('radio', { name: '20', exact: true }).click()
  const short = page.getByTestId('scope-short')
  await expect(short).toBeVisible()
  await expect(short).toContainText('choose all types')
  const n = Number((await short.innerText()).match(/Only (\d+)/)![1])
  expect(n).toBeLessThan(20)
  await expect(page.getByTestId('quiz-start')).toHaveText(n ? `Start: ${n} questions` : /./)
  // Widening clears the note.
  await page.getByRole('radiogroup', { name: 'Question types used' }).getByRole('radio', { name: 'All types' }).click()
  await expect(short).toHaveCount(0)
})

test('Test mode takes typed answers, keeps them when going back, and checks them at the end', async ({ page }) => {
  await start(page, 'en')
  await page.goto('./#/quiz/take/7?src=vocab:N5:6&types=typedReading&n=3&order=mixed&mode=test&seed=7')
  await page.getByTestId('quiz-begin').click()
  await expect(page.getByTestId('test')).toBeVisible()
  const input = page.getByTestId('reading-input')
  // No Check button and no feedback during a test.
  await expect(page.getByRole('button', { name: 'Check' })).toHaveCount(0)
  await input.fill('ああ')
  await page.getByTestId('test-next').click()
  await expect(input).toHaveValue('')
  await input.fill('いい')
  await page.getByRole('button', { name: 'Previous' }).click()
  await expect(input).toHaveValue('ああ')
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByTestId('test-next').click()
  // The third is left blank.
  page.once('dialog', (d) => d.accept())
  await page.getByTestId('finish').click()
  await expect(page.getByTestId('quiz-score')).toContainText('0 of 3 correct')
  await page.getByText('Review every question').click()
  const items = page.getByTestId('review-item')
  await expect(items).toHaveCount(3)
  await expect(items.nth(0).getByTestId('review-answer')).toContainText('ああ')
  await expect(items.nth(0).getByTestId('review-answer')).toContainText('Answer')
  await expect(items.nth(0)).toHaveAttribute('data-correct', 'false')
  await expect(items.nth(2).getByText('No answer')).toBeVisible()
})

test('Settings: JLPT types only switches off the other kinds, grouped; all types turns them back on', { tag: '@live' }, async ({ page }) => {
  await start(page, 'en')
  await page.goto('./#/settings')
  const scope = page.getByRole('radiogroup', { name: 'Question types used' })
  await expect(scope.getByRole('radio', { name: 'All types' })).toHaveAttribute('aria-checked', 'true')
  await scope.getByRole('radio', { name: 'JLPT types only' }).click()
  for (const sw of await page.getByTestId('switches-other').getByRole('switch').all()) await expect(sw).not.toBeChecked()
  for (const sw of await page.getByTestId('switches-jlpt').getByRole('switch').all()) await expect(sw).toBeChecked()
  await page.reload()
  await expect(scope.getByRole('radio', { name: 'JLPT types only' })).toHaveAttribute('aria-checked', 'true')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('jlpt.settings.v1')!).state.typeScope)).toBe('jlpt')

  // Lesson practice then asks only the exam's formats (choices and ★ order: no typing, no cards, no games).
  await page.goto('./#/practice/N5/vocab/30')
  const q = page.getByTestId('question')
  await expect(q).toBeVisible()
  await expect(q).toHaveAttribute('data-kind', /^(mc|order)$/)

  await page.goto('./#/settings')
  await scope.getByRole('radio', { name: 'All types' }).click()
  for (const sw of await page.getByTestId('switches-other').getByRole('switch').all()) await expect(sw).toBeChecked()
})
