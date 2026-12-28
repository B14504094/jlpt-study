import { oldSteps, upTo } from '../tests/oldPaths.ts'
import { pathStepKey } from '../src/lib/path.ts'
import type { Level } from '../src/data/schema.ts'
import type { Reader } from '../src/lib/readerPath.ts'
import { expect, test, type Page } from './test.ts'
import { openStages } from './path.ts'

// New grammar points came to lessons that learners had finished (src/data/newPoints.ts): the lesson stays finished and says
// 「新」 on the path, and on its page the point itself does, until it is learned.
const past = async (page: Page, level: Level, lesson: number, reader: Reader, lang: 'zh-Hant' | 'en', theme = 'light', version = 8) => {
  const steps = oldSteps(level, reader, version).findIndex((s) => pathStepKey(s) === `grammar:${lesson}`) + 3
  const state = { mistakes: {}, days: {}, conj: {}, speed: {}, unlocked: ['N5', level], last: level, ...upTo(level, reader, steps, [], version) }
  await page.addInitScript(
    ([state, reader, lang, theme, version]) => {
      if (localStorage.getItem('jlpt.progress.v1')) return
      localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang, reader, theme }, version: 1 }))
      localStorage.setItem('jlpt.progress.v1', JSON.stringify({ state, version }))
    },
    [state, reader, lang, theme, version] as const,
  )
}
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)

for (const [level, lesson, id, reader, lang, theme, size, version] of [
  ['N5', 12, 'n5-g-086', 'chinese', 'zh-Hant', 'light', { width: 360, height: 640 }, 8],
  ['N3', 16, 'n3-g-119', 'other', 'en', 'dark', { width: 360, height: 640 }, 8],
  ['N2', 10, 'n2-g-139', 'chinese', 'zh-Hant', 'dark', { width: 1452, height: 900 }, 8],
  ['N3', 1, 'n3-g-117', 'other', 'en', 'light', { width: 1452, height: 900 }, 8],
  ['N3', 10, 'n3-g-120', 'other', 'en', 'light', { width: 360, height: 640 }, 9],
  ['N2', 4, 'n2-g-141', 'chinese', 'zh-Hant', 'dark', { width: 360, height: 640 }, 9],
  ['N1', 16, 'n1-g-145', 'chinese', 'zh-Hant', 'light', { width: 1452, height: 900 }, 9],
] as const)
  test(`${level} lesson ${lesson} (${reader}, ${lang}, ${size.width}): done as before, 「新」 on the lesson and on its new point`, async ({ page }) => {
    await past(page, level, lesson, reader, lang, theme, version)
    await page.setViewportSize(size)
    await page.goto(`./#/path/${level}`)
    await openStages(page)
    const step = page.getByTestId(`step-grammar:${lesson}`)
    await expect(step).toHaveAttribute('data-complete', 'true')
    await expect(step.getByTestId('new-label')).toHaveText(lang === 'en' ? 'New' : '新')
    await step.click()
    // One point of the lesson is new, and only that one says so.
    await expect(page.getByTestId('new-point')).toHaveCount(1)
    await expect(page.locator(`a[href="#/grammar/${id}"]`).locator('xpath=ancestor::h2[1]/..').getByTestId('new-point')).toBeVisible()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    if (process.env.SHOTS) {
      await page.getByTestId('new-point').scrollIntoViewIfNeeded()
      await page.screenshot({ path: `${process.env.SHOTS}/4-${level}-${lesson}-${size.width}.png` })
    }
    // Learned: the mark is gone, and the lesson is simply done.
    await page.evaluate((id) => {
      const s = JSON.parse(localStorage.getItem('jlpt.progress.v1')!)
      s.state.cards[id] = Object.values(s.state.cards)[0]
      localStorage.setItem('jlpt.progress.v1', JSON.stringify(s))
    }, id)
    await page.reload()
    await expect(page.locator(`a[href="#/grammar/${id}"]`).first()).toBeVisible()
    await expect(page.getByTestId('new-point')).toHaveCount(0)
  })

test('somebody new to the lesson sees no 「新」, and is asked about the new point', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader: 'chinese', unlockAll: true }, version: 1 })))
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('./#/level/N5/grammar/12')
  await expect(page.locator('a[href="#/grammar/n5-g-086"]').first()).toBeVisible()
  await expect(page.getByTestId('new-point')).toHaveCount(0)
  await page.goto('./#/grammar/n5-g-086')
  await expect(page.locator('main')).toContainText('最好')
  expect(await sideways(page)).toBeLessThanOrEqual(0)
})

test('the chapter 「どう、どうして」 teaches どうやって', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader: 'chinese' }, version: 1 })))
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('./#/topic/question-how?level=N5')
  await expect(page.locator('main')).toContainText('どうやって')
  expect(await sideways(page)).toBeLessThanOrEqual(0)
  if (process.env.SHOTS) {
    await page.getByText('どうやって').first().scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${process.env.SHOTS}/4-question-how.png` })
  }
})
