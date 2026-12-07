import { expect, test } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }

// Regression tests for M-076 (content pages waited for whole-level data and 1.5 MB of web fonts:
// LCP 11-21 s on a phone) and M-062 / M-077 (a refused storage write was silent and stalled the page).

// The service worker precaches every lesson in the background; only the page's own requests count here.
test.use({ serviceWorkers: 'block' })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en' }, version: 1 }))
  })
})

test('an N1 vocabulary lesson loads that lesson, not the whole level, and no web fonts', async ({ page }) => {
  const sizes: { url: string; bytes: number }[] = []
  page.on('response', async (r) => {
    const url = r.url()
    if (!/\.(js|woff2?)(\?|$)/.test(url)) return
    sizes.push({ url, bytes: (await r.body().catch(() => Buffer.alloc(0))).length })
  })
  await page.goto('./#/level/N1/vocab/1')
  await expect(page.getByTestId('practice').first()).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect(sizes.filter((s) => /\.woff2?/.test(s.url)).map((s) => s.url)).toEqual([])
  const js = sizes.reduce((n, s) => n + s.bytes, 0)
  // The app shell is about 0.75 MB; the whole N1 level was another 5 MB.
  expect(js, sizes.map((s) => `${s.url.replace(/.*\//, '')} ${s.bytes}`).join('\n')).toBeLessThan(1_500_000)
})

test('a grammar point of N1 loads only its own lesson', async ({ page }) => {
  let js = 0
  page.on('response', async (r) => {
    if (/\.js(\?|$)/.test(r.url())) js += (await r.body().catch(() => Buffer.alloc(0))).length
  })
  await page.goto('./#/grammar/n1-g-010')
  await expect(page.locator('h1').first()).toBeVisible()
  await page.waitForLoadState('networkidle')
  // December 2026: the app shell is 0.88 MB, the N1, N2 and N3 outlines (for links to grammar at other
  // levels) 0.53 MB, the lesson 0.05 MB, so 1.50 MB in all. The whole N1 level would add another 5 MB.
  expect(js).toBeLessThan(1_600_000)
})

test('when the browser refuses to save, a warning is shown and the page keeps working', async ({ page }) => {
  await page.goto('./#/settings')
  await expect(page.getByText(en['settings.theme']).first()).toBeVisible()
  await expect(page.getByTestId('storage-warning')).toHaveCount(0)
  // From now on every write is refused (storage full or blocked).
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError')
    }
  })
  await page.getByRole('radio', { name: en['settings.theme.dark'] }).click()
  await expect(page.getByTestId('storage-warning')).toBeVisible()
  await expect(page.locator('html')).toHaveClass(/dark/)
})
