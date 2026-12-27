import { lineEnds } from './line-ends.ts'
import { expect, test, type Page } from './test.ts'
import { answerHandsOn } from './handsOn.ts'
import en from '../src/i18n/en.json' with { type: 'json' }

// A mobile-emulated page widens its layout viewport to fit overflowing content, which hides the bug; use a plain 375 px window.
test.use({ isMobile: false, viewport: { width: 375, height: 812 } })

// Batch 4 regressions (REVIEW.md M-069, M-070, M-071, M-082..M-085). Each one failed before its fix.

async function englishUi(page: Page) {
  await page.addInitScript(() => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en' }, version: 1 }))
  })
}

const overflow = (page: Page) => page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }))

const PHONE_ROUTES = [
  ...['N5', 'N4', 'N3', 'N2', 'N1'].flatMap((l) => ['vocab', 'grammar', 'kanji'].map((tab) => `#/level/${l}?tab=${tab}`)),
  '#/learn',
  '#/path/N5',
  '#/path/N1',
]

// M-071: lesson lists were `grid gap-2` with no column template, so long rows widened the page.
test('no route scrolls sideways at 375 px', async ({ page }) => {
  await englishUi(page)
  await page.setViewportSize({ width: 375, height: 812 })
  const bad: string[] = []
  for (const r of PHONE_ROUTES) {
    await page.goto('./' + r)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1200)
    const { scroll, inner } = await overflow(page)
    if (scroll > inner) bad.push(`${r}: ${scroll} > ${inner}`)
  }
  expect(bad).toEqual([])
})

test('the grammar lists fit at 768 px', async ({ page }) => {
  await englishUi(page)
  await page.setViewportSize({ width: 768, height: 1024 })
  const bad: string[] = []
  for (const l of ['N5', 'N4', 'N3', 'N2', 'N1']) {
    await page.goto(`./#/level/${l}?tab=grammar`)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1200)
    const { scroll, inner } = await overflow(page)
    if (scroll > inner) bad.push(`${l}: ${scroll} > ${inner}`)
  }
  expect(bad).toEqual([])
})

// M-069: wide topic tables were squeezed to one character per line instead of scrolling.
test('topic tables scroll instead of squeezing at 360 px', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant' }, version: 1 })))
  await page.setViewportSize({ width: 360, height: 640 })
  for (const r of ['#/topic/keigo?level=N1', '#/topic/keigo?level=N2', '#/topic/particles?level=N1', '#/topic/question-how?level=N5']) {
    await page.goto('./' + r)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1200)
    // Every column keeps a readable width (the table scrolls inside its wrapper if that is too much): three characters
    // of a translation in a line, two of a heading.
    const info = await page.evaluate(() => {
      const cells = [...document.querySelectorAll<HTMLElement>('.topic-table :is(th, td.is-text)')].filter((c) => c.offsetWidth > 0)
      return {
        page: document.documentElement.scrollWidth <= window.innerWidth,
        cells: cells.length > 10,
        squeezed: cells.filter((c) => c.clientWidth - 8 < parseFloat(getComputedStyle(c).fontSize) * (c.tagName === 'TH' ? 2 : 2.9)).map((c) => c.textContent),
      }
    })
    expect(info, r).toEqual({ page: true, cells: true, squeezed: [] })
  }
})

// M-070: the information-retrieval notice table was squeezed (クラス broke into クラ/ス). Its cells wrap between words
// only; what does not fit slides (all tables: notice-tables.spec.ts).
test('the notice table never breaks a word at 375 px', async ({ page }) => {
  await englishUi(page)
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('./#/reading/n5-rd-008')
  await expect(page.getByTestId('notice')).toBeVisible()
  const res = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('[data-testid="notice"] td, [data-testid="notice"] th')]
    return {
      cells: cells.length,
      page: document.documentElement.scrollWidth <= window.innerWidth,
    }
  })
  expect(res.page).toBe(true)
  expect(res.cells).toBeGreaterThan(8)
  expect((await lineEnds(page)).wrong).toEqual([])
})

async function startCheckpoint(page: Page) {
  await englishUi(page)
  await page.goto('./#/checkpoint/N5')
  await page.getByTestId('checkpoint-start').click()
  await expect(page.getByTestId('question')).toBeVisible()
}

// M-082: Enter anywhere advanced the checkpoint question and swallowed the focused control.
test('Enter on a focused option selects it in a checkpoint test and does not advance', async ({ page }) => {
  await startCheckpoint(page)
  const before = await page.getByTestId('question').innerText()
  await page.getByTestId('option-1').focus()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('option-1')).toHaveAttribute('aria-pressed', 'true')
  expect(await page.getByTestId('question').innerText()).toBe(before)
})

// Answers questions until one of the wanted kind is on screen (flash cards are graded, the rest answered at random).
async function advanceTo(page: Page, want: string) {
  const q = page.getByTestId('question')
  for (let i = 0; i < 30; i++) {
    const kind = await q.getAttribute('data-kind')
    if (kind === want) return true
    if (kind === 'memory') return false
    if ((await answerHandsOn(page, kind)) !== undefined) continue
    if (kind === 'flash') {
      await page.getByTestId('flash-flip').click()
      await page.getByTestId('grade-4').click()
    } else if (kind === 'type') {
      await page.getByTestId('reading-input').fill('x')
      await page.getByTestId('reading-input').press('Enter')
      await page.getByTestId('next').click()
    } else if (kind === 'match') {
      return false
    } else {
      await page.getByTestId('option-0').click()
      await page.getByTestId('next').click()
    }
  }
  return false
}

// M-083: Enter on the Quit link (or any link) during feedback advanced the question.
test('Enter on the Quit link after answering leaves the practice session', async ({ page }) => {
  await englishUi(page)
  await page.goto('./#/practice/N5/vocab/1')
  test.skip(!(await advanceTo(page, 'mc')), 'no multiple-choice question in this lesson')
  await page.getByTestId('option-0').click()
  await expect(page.getByTestId('feedback')).toBeVisible()
  await page.waitForLoadState('networkidle')
    await page.waitForTimeout(1200)
  await page.getByRole('link', { name: en['practice.quit'] }).focus()
  await page.keyboard.press('Enter')
  await expect(page).not.toHaveURL(/#\/practice\//)
})

// M-084: before a flash card was flipped, Space and Enter were taken from every control.
test('Enter on the Quit link before flipping a flash card follows the link', async ({ page }) => {
  await englishUi(page)
  await page.goto('./#/practice/N5/vocab/1')
  test.skip(!(await advanceTo(page, 'flash')), 'no flash card in this lesson')
  await page.getByRole('link', { name: en['practice.quit'] }).focus()
  await page.keyboard.press('Enter')
  await expect(page).not.toHaveURL(/#\/practice\//)
})

// M-085: every question on a reading page listened to the number keys, so "1" answered them all.
test('pressing 1 on a reading passage answers at most one question', async ({ page }) => {
  await englishUi(page)
  await page.goto('./#/reading/n5-rd-005')
  await expect(page.getByTestId('reading-page')).toBeVisible()
  expect(await page.getByTestId('option-0').count()).toBeGreaterThanOrEqual(2)
  await page.locator('body').click({ position: { x: 1, y: 1 } })
  await page.keyboard.press('1')
  const pressed = await page.locator('[data-testid="option-0"][aria-pressed="true"]').count()
  expect(pressed).toBeLessThanOrEqual(1)
})
