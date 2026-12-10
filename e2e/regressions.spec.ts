import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }

// Regression tests for bugs found in the pre-launch review (REVIEW.md). Each one failed before its fix.

function collectErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  return errors
}

async function englishUi(page: Page) {
  await page.addInitScript(() => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en' }, version: 1 }))
  })
}

// C-025: pressing Start in the kana drill blanked the page (Session read q.itemIds[0] of a kana question, which has none).
test('the kana drill starts and can be answered in read, pick and type modes', { tag: '@live' }, async ({ page }) => {
  const errors = collectErrors(page)
  await englishUi(page)
  for (const mode of ['read', 'pick', 'type'] as const) {
    await page.goto('./#/kana')
    await page.goto('./#/kana/drill')
    await page.getByRole('radiogroup', { name: en['kana.drill.mode'] }).getByRole('radio', { name: en[`kana.mode.${mode}`] }).click()
    await page.getByTestId('kana-drill-start').click()
    const question = page.getByTestId('question')
    await expect(question).toBeVisible()
    if (mode === 'type') {
      await page.getByTestId('reading-input').fill('a')
      await page.getByTestId('reading-input').press('Enter')
    } else {
      await page.getByTestId('option-0').click()
    }
    await expect(page.getByTestId('feedback')).toBeVisible()
    await page.getByTestId('next').click()
    await expect(question).toBeVisible()
  }
  expect(errors).toEqual([])
})

// C-026: a reload in the middle of a test (the service worker used to reload by itself after a deployment)
// restarted checkpoint tests, mock exams and practice sessions. They now resume where they were.
test('a checkpoint test, a mock exam and a practice session resume after a reload', { tag: '@live' }, async ({ page }) => {
  const errors = collectErrors(page)
  await englishUi(page)
  page.on('dialog', (d) => d.accept())
  const answerTestQuestions = async (n: number) => {
    for (let i = 0; i < n; i++) {
      await page.getByTestId('question').getByTestId('option-1').click()
      await page.getByTestId('test-next').click()
    }
  }
  const questionText = () => page.getByTestId('question').innerText()

  // Checkpoint: 3 answers, reload, same question and the 3 answers kept.
  await page.goto('./#/checkpoint/N5')
  await page.getByTestId('checkpoint-start').click()
  await answerTestQuestions(3)
  const before = await questionText()
  await page.reload()
  await expect(page.getByTestId('test')).toBeVisible()
  expect(await questionText()).toBe(before)
  await expect(page.getByTestId('test').getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3')

  // Leaving the page inside the app forgets the test, as before.
  await page.goto('./#/')
  await page.goto('./#/checkpoint/N5')
  await expect(page.getByTestId('checkpoint-start')).toBeVisible()

  // Mock exam: same check inside the first section.
  await page.goto('./#/mock/N5')
  await page.getByTestId('mock-start').click()
  await answerTestQuestions(2)
  const mockBefore = await questionText()
  await page.reload()
  await expect(page.getByTestId('test')).toBeVisible()
  expect(await questionText()).toBe(mockBefore)
  await expect(page.getByTestId('test').getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2')

  // Practice session: answer one question, reload on the feedback, the same question and feedback come back.
  await page.goto('./#/')
  await page.goto('./#/practice/N5/vocab/1')
  const q = page.getByTestId('question')
  await expect(q).toBeVisible()
  const kind = await q.getAttribute('data-kind')
  const practiceBefore = await q.innerText()
  if (kind === 'flash') {
    await page.getByTestId('flash-flip').click()
    await page.getByTestId('grade-4').click()
    const second = await q.innerText()
    await page.reload()
    await expect(q).toBeVisible()
    expect(await q.innerText()).toBe(second)
  } else {
    expect(['mc', 'order', 'type']).toContain(kind)
    if (kind === 'type') {
      await page.getByTestId('reading-input').fill('x')
      await page.getByTestId('reading-input').press('Enter')
    } else await page.getByTestId('option-0').click()
    await expect(page.getByTestId('feedback')).toBeVisible()
    // The answered question (with its right/wrong marks) comes back as it was.
    const answered = await q.innerText()
    expect(answered.split(/\r?\n/)[0]).toBe(practiceBefore.split(/\r?\n/)[0])
    await page.reload()
    await expect(page.getByTestId('feedback')).toBeVisible()
    expect(await q.innerText()).toBe(answered)
  }
  expect(errors).toEqual([])
})
