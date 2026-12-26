import { oldSteps, upTo } from '../tests/oldPaths.ts'
import type { Level } from '../src/data/schema.ts'
import type { Reader } from '../src/lib/readerPath.ts'
import { expect, test, type Page } from './test.ts'
import { openStages } from './path.ts'

// Chapters changed their places (lib/movedPath.ts): a learner in the middle of the old path goes on with the same step,
// and what now stands behind them says 「新」, to open if they like. (Every place of every path: tests/moved-path.test.ts.)
const save = async (page: Page, level: Level, reader: Reader, steps: number, lang: 'zh-Hant' | 'en') => {
  const state = { mistakes: {}, days: {}, conj: {}, speed: {}, unlocked: ['N5', level], last: level, ...upTo(level, reader, steps) }
  await page.addInitScript(
    ([state, reader, lang]) => {
      if (localStorage.getItem('jlpt.progress.v1')) return
      localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang, reader }, version: 1 }))
      localStorage.setItem('jlpt.progress.v1', JSON.stringify({ state, version: 6 }))
    },
    [state, reader, lang] as const,
  )
}
const skipped = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('jlpt.progress.v1')!).state.skipped as Record<string, number>)

test('57 of the 115 N5 steps: the same next step, and 「新」 on what came behind', async ({ page }) => {
  expect(oldSteps('N5', 'chinese')).toHaveLength(115)
  await save(page, 'N5', 'chinese', 57, 'zh-Hant')
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('./#/path/N5')
  await expect(page.getByTestId('step-conjugation:ta')).toContainText('現在')
  // A closed stage says that there is something new in it.
  await expect(page.locator('[data-testid^="stage-toggle-"][aria-expanded="false"] .step-new')).not.toHaveCount(0)
  await openStages(page)
  for (const key of ['topic:loanwords', 'grammar:4']) {
    await expect(page.getByTestId(`step-${key}`)).toHaveAttribute('data-complete', 'true')
    await expect(page.getByTestId(`step-${key}`).getByTestId('new-label')).toHaveText('新')
  }
  // (And the page on sounds has new parts: e2e/chinese-chapters.spec.ts.)
  await expect(page.getByTestId('new-label')).toHaveCount(3)
  await expect(page.locator('main')).not.toContainText('已跳過')
  // No sideways scroll with the label on.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)

  // It opens like any other step, and is just done once its questions are passed.
  await page.getByTestId('step-topic:loanwords').click()
  await expect(page).toHaveURL(/#\/topic\/loanwords\?level=N5/)
  expect((await skipped(page))['N5:topic:loanwords']).toBe(0)
  await page.goto('./#/')
  await expect(page.getByTestId('next-step')).toHaveAttribute('href', '#/level/N5/conjugation/ta')
})

test('N4 in English: the lesson that was divided stays done, and nothing is to do again', async ({ page }) => {
  const at = oldSteps('N4', 'other').findIndex((s) => s.kind === 'grammar' && s.lesson === 8) + 1
  await save(page, 'N4', 'other', at, 'en')
  await page.goto('./#/path/N4')
  await openStages(page)
  for (const key of ['grammar:8', 'grammar:9', 'conjugation:causativePassive']) await expect(page.getByTestId(`step-${key}`)).toHaveAttribute('data-complete', 'true')
  await expect(page.getByTestId('step-grammar:10')).toHaveAttribute('data-complete', 'false')
  await expect(page.getByTestId('new-label').first()).toHaveText('New')
  await expect(page.locator('main')).not.toContainText('Skipped')
})
