import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }

// Batch 4 accessibility regressions (REVIEW.md M-072, M-074, M-075, M-088..M-092). Each one failed before its fix.
test.use({ isMobile: false, viewport: { width: 375, height: 812 } })

async function englishUi(page: Page, extra: Record<string, unknown> = {}) {
  await page.addInitScript((x) => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en', ...x }, version: 1 }))
  }, extra)
}

// M-091: the first-visit dialog took no focus and left the app behind it tabbable.
test('the language picker holds the focus and the page behind it is inert', async ({ page }) => {
  await page.goto('./')
  const picker = page.getByRole('dialog')
  await expect(picker).toBeVisible()
  await expect(picker.getByRole('heading')).toBeFocused()
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true)
  }
  expect(await page.locator('header').evaluate((el) => (el as HTMLElement).inert)).toBe(true)
  expect(await page.locator('h1').count()).toBeLessThanOrEqual(1)
})

// M-090: the kana dialog did not take focus, did not trap Tab and lost the focus on close.
test('the kana dialog takes focus, traps Tab and gives focus back', async ({ page }) => {
  await englishUi(page)
  await page.goto('./#/kana')
  const cell = page.getByTestId('kana-あ')
  await cell.focus()
  await page.keyboard.press('Enter')
  const detail = page.getByTestId('kana-detail')
  await expect(detail).toBeFocused()
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab')
    expect(await detail.evaluate((d) => d.contains(document.activeElement))).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(detail).toBeHidden()
  await expect(cell).toBeFocused()
})

// M-088: "show furigana on tap" could not be used from the keyboard.
test('tap-mode furigana opens with the keyboard', async ({ page }) => {
  await englishUi(page, { furigana: 'tap' })
  await page.goto('./#/topic/numbers?level=N5')
  const tap = page.locator('[lang="ja"][role="button"]').first()
  await expect(tap).toHaveAttribute('aria-pressed', 'false')
  await tap.focus()
  await page.keyboard.press('Enter')
  await expect(tap).toHaveAttribute('aria-pressed', 'true')
  expect(await page.locator('a [role="button"], button [role="button"]').count()).toBe(0)
})

// M-075: scrollable tables could not be reached with the keyboard.
test('scrollable topic tables are named, focusable regions', async ({ page }) => {
  await englishUi(page)
  await page.goto('./#/topic/numbers?level=N5')
  const regions = page.locator('div.overflow-x-auto:has(> table)')
  await expect(regions.first()).toBeVisible()
  const bad = await regions.evaluateAll((els) => els.filter((e) => e.getAttribute('tabindex') !== '0' || e.getAttribute('role') !== 'region' || !e.getAttribute('aria-label')).length)
  expect(bad).toBe(0)
})

// M-072 and M-092: progress bars had no name; the kanji heading used Chinese glyph forms.
test('progress bars are named and the kanji heading is Japanese', async ({ page }) => {
  await englishUi(page)
  await page.goto('./#/practice/n5/grammar/1')
  const bar = page.getByRole('progressbar').first()
  await expect(bar).toHaveAttribute('aria-label', /\d+ \/ \d+/)
  await page.goto('./#/level/N5/kanji/1')
  await page.locator('a[href*="/kanji/n5-k-"]').first().click()
  const h1 = page.getByRole('heading', { level: 1 })
  await expect(h1).toContainText(en['kanji.title'].replace(' {char}', ''))
  expect(await h1.locator('span[lang="ja"]').count()).toBe(1)
})

// M-074: header and test controls were 36-40 px; the minimum touch target is 44 px.
test('header and test controls are at least 44 px', async ({ page }) => {
  await englishUi(page)
  await page.goto('./#/level/N5/kanji/1')
  const small: string[] = []
  for (const sel of ['header a[href="#/about"]', '[data-testid="lang-toggle"]', 'main a[aria-label="' + en['common.back'] + '"]']) {
    const box = await page.locator(sel).first().boundingBox()
    if (!box || box.width < 44 || box.height < 44) small.push(`${sel}: ${box?.width}x${box?.height}`)
  }
  expect(small).toEqual([])
})

// M-086: right and wrong options were marked by colour only.
test('answered options say which one is right, not only by colour', async ({ page }) => {
  await englishUi(page)
  await page.goto('./#/practice/n5/grammar/1')
  const q = page.getByTestId('question')
  await expect(q).toBeVisible()
  // The first question's kind is random; only choice questions have options to mark.
  test.skip(!['mc', 'order'].includes((await q.getAttribute('data-kind')) ?? ''), 'not a choice question')
  await page.getByTestId('option-0').click()
  await expect(page.locator('button[data-testid^="option-"][data-correct="true"]')).toContainText(en['practice.correct'])
  const picked = page.getByTestId('option-0')
  if ((await picked.getAttribute('data-correct')) === 'false') await expect(picked).toContainText(en['practice.wrong'])
})
