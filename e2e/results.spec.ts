import { expect, test, type Page } from './test.ts'

// The page after a round: the percentage counts what was answered, what was skipped stands next to it, and a handful of
// answers gets no percentage at all.
const start = (page: Page, lang: 'en' | 'zh-Hant', theme = 'light') =>
  page.addInitScript(([lang, theme]) => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang, reader: lang === 'en' ? 'other' : 'chinese', theme }, version: 1 })), [lang, theme] as const)

/** A round of ten: the first `answers` get the first option, the rest is skipped. Gives how many were right. */
async function kana(page: Page, answers: number) {
  await page.goto('./#/kana')
  await page.goto('./#/kana/drill')
  await page.getByRole('radio', { name: '10', exact: true }).click()
  await page.getByTestId('kana-drill-start').click()
  let right = 0
  for (let i = 0; i < 10; i++) {
    if (i < answers) {
      await page.getByTestId('option-0').click()
      if ((await page.getByTestId('feedback').getAttribute('data-correct')) === 'true') right++
    } else await page.getByTestId('skip').click()
    await page.getByTestId('next').click()
  }
  return right
}
const summary = (page: Page) => page.getByTestId('session-summary')
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)

for (const [lang, theme, size] of [
  ['zh-Hant', 'light', { width: 360, height: 640 }],
  ['en', 'dark', { width: 1452, height: 900 }],
] as const)
  test(`practice (${lang}): five answers and five skipped, four and six, none at all`, async ({ page }) => {
    await start(page, lang, theme)
    await page.setViewportSize(size)
    const says = (right: number, of: number, skipped: number) => (lang === 'en' ? `${right} of ${of} correct · ${skipped} skipped` : `答對 ${right} / ${of} 題 ‧ 跳過 ${skipped} 題`)

    let right = await kana(page, 5)
    await expect(summary(page)).toContainText(`${right * 20}%`)
    await expect(summary(page)).toContainText(says(right, 5, 5))
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/5-result-${size.width}.png` })

    right = await kana(page, 4)
    await expect(summary(page)).toContainText(says(right, 4, 6))
    await expect(summary(page)).not.toContainText('%')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/5-result-few-${size.width}.png` })

    await kana(page, 0)
    await expect(summary(page)).toContainText(lang === 'en' ? '10 skipped' : '跳過 10 題')
    await expect(summary(page)).not.toContainText(/%|correct|答對/)
  })

test('a quiz: the percentage and the rows leave out what was skipped, and the button says what comes again', async ({ page }) => {
  await start(page, 'zh-Hant')
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('./#/quiz/take/7?src=vocab:N5:2,vocab:N5:3&types=meaning&n=10&order=grouped&mode=practice&v=3&rd=other&seed=7')
  await page.getByTestId('quiz-begin').click()
  let right = 0
  for (let i = 0; i < 10; i++) {
    if (i < 5) {
      await page.getByTestId('option-0').click()
      if ((await page.getByTestId('feedback').getAttribute('data-correct')) === 'true') right++
    } else await page.getByTestId('skip').click()
    await page.getByTestId('next').click()
  }
  await expect(page.getByTestId('quiz-percent')).toHaveText(`${right * 20}%`)
  await expect(page.getByTestId('quiz-score')).toHaveText(`答對 ${right} 題，共 5 題 ‧ 跳過 5 題`)
  await expect(page.getByTestId('quiz-retry-wrong')).toHaveText(right === 5 ? '練跳過的題目（5）' : `練答錯和跳過的題目（${10 - right}）`)
  // The second lesson was skipped as a whole: no 0 %.
  await expect(page.getByTestId('by-source-vocab:N5:3')).toContainText('跳過 5 題')
  await expect(page.getByTestId('by-source-vocab:N5:3')).not.toContainText('%')
  expect(await sideways(page)).toBeLessThanOrEqual(0)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/5-quiz.png`, fullPage: true })
})
