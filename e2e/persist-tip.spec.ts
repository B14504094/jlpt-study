import { expect, test, type Page } from '@playwright/test'

// Safari on iPhone may clear a site's storage after 7 days without a visit. The app asks for persistent
// storage once there is progress, and when the browser says no, the home page suggests adding the site
// to the home screen and exporting a backup.
async function start(page: Page, opts: { granted: boolean; progress: boolean; ios?: boolean }) {
  await page.addInitScript(({ granted, progress, ios }) => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant' }, version: 1 }))
    if (progress && !localStorage.getItem('jlpt.progress.v1')) {
      const day = Math.floor(Date.now() / 86400000)
      localStorage.setItem('jlpt.progress.v1', JSON.stringify({ state: { cards: { 'n5-v-0001': { ef: 2.5, iv: 3, reps: 2, due: day + 3, lapses: 0 } } }, version: 1 }))
    }
    const w = window as unknown as { __persistCalls: number }
    w.__persistCalls = 0
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: {
        persisted: async () => false,
        persist: async () => {
          w.__persistCalls++
          return granted
        },
        estimate: async () => ({ usage: 0, quota: 1e9 }),
      },
    })
    if (ios) Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' })
  }, opts)
}

test('with progress and no persistent storage, the home page shows the tip until "Got it"', async ({ page }) => {
  await start(page, { granted: false, progress: true, ios: true })
  await page.goto('./')
  const tip = page.getByTestId('persist-tip')
  await expect(tip).toBeVisible()
  await expect(tip).toContainText('加入主畫面')
  await expect(tip).toContainText('7 天')
  expect(await page.evaluate(() => (window as unknown as { __persistCalls: number }).__persistCalls)).toBe(1)
  // Export downloads a backup and hides the tip.
  const download = page.waitForEvent('download')
  await page.getByTestId('persist-export').click()
  expect((await download).suggestedFilename()).toMatch(/^jlpt-study-progress-\d{4}-\d{2}-\d{2}\.json$/)
  await expect(tip).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('stat-streak')).toBeVisible()
  await expect(page.getByTestId('persist-tip')).toHaveCount(0)
  // Settings says the browser may clear it.
  await page.goto('./#/settings')
  await expect(page.getByTestId('persist-status')).toContainText('可能會清除')
})

test('no tip when the browser grants persistent storage, and none before anything is learned', async ({ page }) => {
  await start(page, { granted: true, progress: true })
  await page.goto('./')
  await expect(page.getByTestId('stat-streak')).toBeVisible()
  await expect(page.getByTestId('persist-tip')).toHaveCount(0)
  await page.goto('./#/settings')
  await expect(page.getByTestId('persist-status')).toContainText('不會自動清除')
})

test('a new visitor is not asked for persistent storage', async ({ page }) => {
  await start(page, { granted: false, progress: false })
  await page.goto('./')
  await expect(page.getByTestId('stat-streak')).toBeVisible()
  await expect(page.getByTestId('persist-tip')).toHaveCount(0)
  expect(await page.evaluate(() => (window as unknown as { __persistCalls: number }).__persistCalls)).toBe(0)
})
