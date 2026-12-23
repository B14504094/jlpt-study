import { expect, test, type Page } from '@playwright/test'

// The conjugation section is not a JLPT question type: only the N5→N4 and N4→N3 checkpoints have it, labelled as
// such, scored apart from the JLPT sections; passing needs 70% in both. N3, N2 and N1 checkpoints have none.
const start = (page: Page, lang: 'en' | 'zh-Hant', theme: 'light' | 'dark' = 'light') =>
  page.addInitScript(
    ({ lang, theme }) => {
      if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang, theme, unlockAll: true }, version: 1 }))
    },
    { lang, theme },
  )

interface Q {
  section?: string
  answer: number
}

/** The test's questions with their answers, from the run kept for a reload. */
async function runQuestions(page: Page): Promise<Q[]> {
  return page.evaluate(() => {
    for (const k of Object.keys(sessionStorage)) {
      const v = JSON.parse(sessionStorage.getItem(k)!)
      if (v && Array.isArray(v.questions)) return v.questions as Q[]
    }
    throw new Error('no run saved')
  })
}

/** Answer every question: right or wrong as `right` says. */
async function answerAll(page: Page, right: (q: Q) => boolean) {
  const qs = await runQuestions(page)
  for (let i = 0; i < qs.length; i++) {
    const q = qs[i]
    const options = await page.getByTestId('question').locator('[data-testid^="option-"]').count()
    await page.getByTestId(`option-${right(q) ? q.answer : (q.answer + 1) % options}`).click()
    if (i < qs.length - 1) await page.getByTestId('test-next').click()
  }
  await page.getByTestId('finish').click()
  return qs
}

test('N5→N4: the conjugation section is labelled, scored on its own, and must reach 70% too', { tag: '@live' }, async ({ page }) => {
  await start(page, 'zh-Hant', 'dark')
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('./#/checkpoint/N5')
  const chips = page.getByTestId('checkpoint-sections').locator('li')
  await expect(chips.last()).toHaveAttribute('data-section', 'conjugation')
  await expect(chips.last()).toHaveText('動詞變化（非 JLPT 題型）')
  await expect(page.getByTestId('checkpoint-conj-note')).toContainText('兩部分都要達到 70%')
  await page.getByTestId('checkpoint-start').click()
  await expect(page.getByTestId('question')).toBeVisible()

  // Every JLPT question right, every conjugation question wrong: 100% is not a pass.
  const qs = await answerAll(page, (q) => q.section !== 'conjugation')
  const conj = qs.filter((q) => q.section === 'conjugation').length
  expect(conj).toBe(4)
  const result = page.getByTestId('checkpoint-result')
  await expect(result).toHaveAttribute('data-passed', 'false')
  await expect(page.getByTestId('checkpoint-percent')).toHaveText('100%')
  // The percentage stands there once, large; the line under it gives the number of right answers.
  expect((await result.innerText()).match(/100%/g)).toHaveLength(1)
  await expect(result).toContainText(/JLPT 題型 ‧ 答對 \d+ \/ \d+ 題/)
  await expect(page.getByTestId('checkpoint-conj')).toContainText('動詞變化（非 JLPT 題型）')
  await expect(page.getByTestId('checkpoint-conj')).toContainText('0%')
  await expect(page.getByTestId('checkpoint-conj')).toHaveAttribute('data-passed', 'false')
  await expect(result).toContainText('JLPT 題型和動詞變化都要達到 70% 才能通過。')
  // The section list has only the JLPT sections.
  await expect(page.getByTestId('checkpoint-section-scores').locator('[data-section="conjugation"]')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)

  // Both parts right: a pass.
  page.once('dialog', (d) => d.accept())
  await page.getByTestId('checkpoint-retake').first().click()
  await expect(page.getByTestId('question')).toBeVisible()
  await answerAll(page, () => true)
  await expect(result).toHaveAttribute('data-passed', 'true')
  await expect(page.getByTestId('checkpoint-conj')).toHaveAttribute('data-passed', 'true')
})

test('N4→N3 has the conjugation section; N3→N2, N2→N1 and N1 do not', async ({ page }) => {
  await start(page, 'en')
  for (const [level, has] of [
    ['N4', true],
    ['N3', false],
    ['N2', false],
    ['N1', false],
  ] as const) {
    await page.goto(`./#/checkpoint/${level}`)
    const chips = page.getByTestId('checkpoint-sections')
    await expect(chips.locator('li').first()).toBeVisible()
    await expect(chips.locator('[data-section="conjugation"]')).toHaveCount(has ? 1 : 0)
    if (has) await expect(chips.locator('[data-section="conjugation"]')).toHaveText('Conjugation (not a JLPT question type)')
    await expect(page.getByTestId('checkpoint-conj-note')).toHaveCount(has ? 1 : 0)
  }
  // An N3 test has no conjugation question, and its result no conjugation score.
  await page.goto('./#/checkpoint/N3')
  await page.getByTestId('checkpoint-start').click()
  await expect(page.getByTestId('question')).toBeVisible()
  const qs = await runQuestions(page)
  expect(qs.some((q) => q.section === 'conjugation')).toBe(false)
})
