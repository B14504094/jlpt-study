import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }

// Regressions from the December 2026 bug hunt (BUGS.md). Each failed before its fix.

async function englishUi(page: Page) {
  await page.addInitScript(() => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en', unlockAll: true }, version: 1 }))
  })
}

const SAVED = 'jlpt.resume:/practice/N5/vocab/1:session'

type Saved = { questions: { kind: string; options?: unknown }[]; index: number }

/** Opens a practice lesson and edits the session it saves for a reload, then reloads. */
async function reloadWithSaved(page: Page, edit: (s: Saved) => Saved | null) {
  await page.goto('./#/practice/N5/vocab/1')
  await expect(page.getByTestId('question')).toBeVisible()
  // The session is saved by an effect after the first paint (WebKit may show the question first).
  await expect.poll(() => page.evaluate((k) => sessionStorage.getItem(k) !== null, SAVED)).toBe(true)
  const saved = JSON.parse((await page.evaluate((k) => sessionStorage.getItem(k), SAVED)) ?? 'null') as Saved
  const changed = edit(saved)
  if (!changed) return false
  await page.evaluate(([k, v]) => sessionStorage.setItem(k, v), [SAVED, JSON.stringify(changed)])
  await page.reload()
  return true
}

// B-01: on a short phone screen (an iPhone SE in Safari shows about 375 × 553) the grade buttons stayed under the bottom bar.
test('after flipping a flash card on a short phone, the grade buttons are on screen and not under the bottom bar', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 553 })
  await englishUi(page)
  const ok = await reloadWithSaved(page, (s) => {
    const i = s.questions.findIndex((q) => q.kind === 'flash')
    return i < 0 ? null : { ...s, index: i }
  })
  test.skip(!ok, 'this lesson drew no flash card')
  await expect(page.getByTestId('question')).toHaveAttribute('data-kind', 'flash')
  await page.getByTestId('flash-flip').click()
  const grade = page.getByTestId('grade-3')
  await expect(grade).toBeVisible()
  await expect
    .poll(
      () =>
        grade.evaluate((el) => {
          const r = el.getBoundingClientRect()
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
          return !!hit && el.contains(hit)
        }),
      { timeout: 3000 },
    )
    .toBe(true)
})

// B-02: a saved session this build cannot read crashed the page on every visit until the tab was closed.
test('a saved session in an unreadable shape starts the lesson afresh instead of crashing', async ({ page }) => {
  await englishUi(page)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await reloadWithSaved(page, (s) => ({ ...s, index: -1 }))
  await expect(page.getByTestId('question')).toBeVisible()
  await expect(page.getByTestId('error-boundary')).toHaveCount(0)
  // A shape that passes the check but breaks a question view (options gone): the page recovers by itself.
  await reloadWithSaved(page, (s) => ({ ...s, index: 0, questions: s.questions.map((q) => ({ ...q, options: undefined, pairs: undefined })) }))
  await expect(page.getByTestId('question')).toBeVisible()
  await expect(page.getByTestId('error-boundary')).toHaveCount(0)
  // and stays fine on the next reload
  await page.reload()
  await expect(page.getByTestId('question')).toBeVisible()
  expect(errors.filter((e) => !/options|pairs|itemIds|length/.test(e))).toEqual([])
})

// B-11: importing while storage was full said "Progress imported." and the import was gone after a reload.
test('importing a backup while storage is full says it was not saved', async ({ page }) => {
  await englishUi(page)
  await page.addInitScript(() => {
    const real = Storage.prototype.setItem
    Storage.prototype.setItem = function (k: string, v: string) {
      if ((window as unknown as { __full?: boolean }).__full && this === window.localStorage) throw new DOMException('full', 'QuotaExceededError')
      return real.call(this, k, v)
    }
  })
  await page.goto('./#/settings')
  const download = page.waitForEvent('download')
  await page.getByTestId('export').click()
  const file = await (await download).path()
  await page.evaluate(() => ((window as unknown as { __full: boolean }).__full = true))
  page.once('dialog', (d) => void d.accept())
  await page.getByTestId('import-input').setInputFiles(file)
  await expect(page.getByText(en['settings.import.unsaved'])).toBeVisible()
  await expect(page.getByText(en['settings.import.ok'])).toHaveCount(0)
})

// B-13: a long query without spaces widened the Search page.
test('a long search query does not widen the page', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await englishUi(page)
  await page.goto('./#/search')
  await page.getByTestId('search-input').fill('x'.repeat(200))
  // Without a service worker the search index is hundreds of chunks: WebKit under a parallel run can take a while.
  await expect(page.getByTestId('search-none')).toBeVisible({ timeout: 30_000 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
})
