import { expect, test, type Page } from '@playwright/test'
import { fromMenu } from './path.ts'

// A skipped path step counts as complete (tick, progress, Continue moves on) with a "Skipped" label,
// can be unskipped from the step or from the "Skipped steps" list, and loses the label once finished for real.
const start = (page: Page, lang: 'en' | 'zh-Hant') =>
  page.addInitScript((lang) => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang }, version: 1 }))
  }, lang)

test('a skipped step counts as done, is labelled, and can be unskipped', { tag: '@live' }, async ({ page }) => {
  await start(page, 'zh-Hant')
  await page.goto('./#/path/N5')
  const kana = page.getByTestId('step-kana')
  const next = page.getByTestId('path-next')
  await expect(next).toContainText('平假名與片假名')
  await expect(kana).toHaveAttribute('data-complete', 'false')
  await expect(page.getByTestId('skipped-steps')).toHaveCount(0)

  await fromMenu(page, 'kana', 'skip')
  await expect(kana).toHaveAttribute('data-complete', 'true')
  await expect(kana).toHaveAttribute('data-skipped', 'true')
  await expect(kana.getByTestId('skipped-label')).toHaveText('已跳過')
  await page.getByTestId('menu-kana').click()
  await expect(page.getByTestId('stage-start').getByTestId('unskip-kana')).toHaveText('取消跳過')
  await page.keyboard.press('Escape')
  await expect(next).toContainText('發音')
  await expect(page.getByTestId('path')).toContainText('已完成 1/121 步')
  await expect(page.getByTestId('stage-start')).toContainText('1 / 4')

  // The list of skipped steps, reached from the progress line.
  await page.getByTestId('skipped-jump').click()
  const list = page.getByTestId('skipped-steps')
  await expect(list).toBeInViewport()
  await expect(list).toContainText('跳過的步驟')
  await expect(list.getByTestId('skipped-kana')).toHaveText('平假名與片假名')
  await expect(list.getByTestId('skipped-kana')).toHaveAttribute('href', '#/kana')

  // Unskip from the list: the step is unfinished again.
  await list.getByTestId('unskip-kana').click()
  await expect(kana).toHaveAttribute('data-complete', 'false')
  await expect(kana).toHaveAttribute('data-skipped', 'false')
  await expect(page.getByTestId('skipped-steps')).toHaveCount(0)
  await expect(next).toContainText('平假名與片假名')

  // Skip again: it is saved, and the level and home pages count it too.
  await fromMenu(page, 'kana', 'skip')
  await page.reload()
  await expect(kana).toHaveAttribute('data-skipped', 'true')
  await page.goto('./#/level/N5')
  await expect(page.getByTestId('next-step')).toBeVisible()
  await expect(page.locator('main')).toContainText('已完成 1/121 步')
  await expect(page.locator('main')).toContainText('發音')
})

test('finishing a skipped step for real removes its Skipped label', async ({ page }) => {
  await start(page, 'en')
  await page.goto('./#/path/N5')
  await fromMenu(page, 'kana', 'skip')
  await fromMenu(page, 'topic:pronunciation', 'skip')
  await expect(page.getByTestId('step-kana').getByTestId('skipped-label')).toHaveText('Skipped')
  await expect(page.getByTestId('skipped-jump')).toHaveText('2 skipped')
  await page.getByTestId('menu-kana').click()
  await expect(page.getByTestId('stage-start').getByTestId('unskip-kana')).toHaveText('Unskip')

  // The learner passes the kana test (as the test page records it).
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('jlpt.progress.v1')!)
    saved.state.done = { ...saved.state.done, kana: { at: Date.now(), score: 100 } }
    localStorage.setItem('jlpt.progress.v1', JSON.stringify(saved))
  })
  await page.reload()
  const kana = page.getByTestId('step-kana')
  await expect(kana).toHaveAttribute('data-complete', 'true')
  await expect(kana).toHaveAttribute('data-skipped', 'false')
  await expect(kana.getByTestId('skipped-label')).toHaveCount(0)
  await expect(page.getByTestId('menu-kana')).toHaveCount(0)
  await expect(page.getByTestId('skipped-steps').getByTestId('skipped-kana')).toHaveCount(0)
  await expect(page.getByTestId('skipped-jump')).toHaveText('1 skipped')
  await expect(page.getByTestId('path')).toContainText('2 of 121 steps done')
  // Its skip is forgotten, so the label cannot come back.
  await expect.poll(() => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('jlpt.progress.v1')!).state.skipped))).toEqual(['N5:topic:pronunciation'])
})
