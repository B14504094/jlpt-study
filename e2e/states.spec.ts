import { expect, test, type Page } from './test.ts'

// Pages with nothing to show, that do not exist, that did not load, or that crashed: what happened, and one way on.

const start = (page: Page, progress?: object) =>
  page.addInitScript((progress) => {
    localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader: 'chinese' }, version: 1 }))
    if (progress) localStorage.setItem('jlpt.progress.v1', JSON.stringify({ state: progress, version: 5 }))
  }, progress)

/** The one main button (or link that looks like one) of the page. */
async function mainAction(page: Page) {
  await expect(page.locator('main .bg-act')).toHaveCount(1)
  return page.locator('main .bg-act')
}

for (const [name, path] of [
  ['an unknown address', 'no-such-page'],
  ['an unknown topic', 'topic/nothing'],
  ['a level that does not exist', 'level/N9'],
  ['an unknown word', 'word/n5-v-9999'],
  ['an unknown pattern', 'grammar/n5-g-999'],
  ['no reviews due', 'review'],
  ['no mistakes', 'mistakes'],
] as const)
  test(`${name}: a heading, the reason, and one main button that leads home`, async ({ page }) => {
    await start(page)
    await page.goto(`./#/${path}`)
    await expect(page.locator('main h1')).toHaveCount(1)
    // No button for a contents list that is not there.
    await expect(page.getByTestId('column-left')).toHaveCount(0)
    await (await mainAction(page)).click()
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/')
  })

test('data that does not load: one main button asks for it again', async ({ page }) => {
  await start(page)
  // (It is asked for four times first, with longer and longer waits: src/lib/loadFile.ts.)
  test.slow()
  await page.route(/\/assets\/n3\//, (r) => r.abort())
  await page.goto('./#/level/N3/vocab/1')
  await expect(page.getByTestId('load-failed')).toBeVisible({ timeout: 30_000 })
  await page.unroute(/\/assets\/n3\//)
  await (await mainAction(page)).click()
  await expect(page.locator('main h1')).toBeVisible()
  await expect(page.getByTestId('load-failed')).toHaveCount(0)
})

test('a page that crashes says so; its main button loads it again, and the backup can still be saved', async ({ page }) => {
  await start(page, { done: { kana: { at: 1 } } })
  const crash = /\/assets\/About-/
  await page.route(crash, (r) => r.fulfill({ contentType: 'text/javascript', body: "export const AboutPage = () => { throw new Error('test') }" }))
  await page.goto('./#/about')
  const box = page.getByTestId('error-boundary')
  await expect(box.locator('h1')).toBeVisible()
  await expect(page.locator('main .bg-act')).toHaveCount(1)
  const download = page.waitForEvent('download')
  await box.getByRole('button').last().click()
  expect((await download).suggestedFilename()).toMatch(/^jlpt-study-progress-.*\.json$/)
  await page.unroute(crash)
  await page.locator('main .bg-act').click()
  await expect(page.getByTestId('build-info').first()).toBeVisible()
  await expect(box).toHaveCount(0)
})
