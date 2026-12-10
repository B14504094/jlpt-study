import { expect, test, type Page } from '@playwright/test'

// Settings and About show the build ("版本 4dd9597 ‧ 2026-12-07 17:30", Taipei time) with a
// "Check for updates" button. Against the live site, set E2E_COMMIT to the deployed short hash to
// check that the site really serves that commit.
const VERSION = {
  'zh-Hant': /^版本 [0-9a-f]{7}\+? ‧ \d{4}-\d\d-\d\d \d\d:\d\d$/,
  en: /^Version [0-9a-f]{7}\+? · \d{4}-\d\d-\d\d \d\d:\d\d$/,
}

const start = (page: Page, lang: 'en' | 'zh-Hant') =>
  page.addInitScript((lang) => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang }, version: 1 }))
  }, lang)

for (const lang of ['zh-Hant', 'en'] as const) {
  test(`Settings and About show the build version (${lang})`, { tag: lang === 'en' ? '@live' : [] }, async ({ page }) => {
    await start(page, lang)
    for (const route of ['#/settings', '#/about']) {
      await page.goto(`./${route}`)
      const version = page.getByTestId('build-version')
      await expect(version).toHaveText(VERSION[lang])
      if (process.env.E2E_COMMIT) await expect(version).toContainText(process.env.E2E_COMMIT)
      // The build time is not in the future (Taipei time, give or take a minute).
      const shown = (await version.innerText()).match(/\d{4}-\d\d-\d\d \d\d:\d\d/)![0]
      const now = new Date(Date.now() + 8 * 3600_000 + 60_000).toISOString().slice(0, 16).replace('T', ' ')
      expect(shown <= now).toBe(true)
      await expect(page.getByTestId('check-updates')).toBeVisible()
    }
  })
}

// The tests block service workers (each one downloads the whole site for offline use), so the check
// says the browser keeps no offline copy. The service-worker cases are unit-tested (update-policy.test.ts).
test('without a service worker, the check says a reload gets the latest version', async ({ page }) => {
  await start(page, 'zh-Hant')
  await page.goto('./#/settings')
  await page.getByTestId('check-updates').click()
  await expect(page.getByTestId('update-status')).toHaveText('這個瀏覽器沒有保存網站的離線版本，重新整理頁面就會取得最新版本。')
  await expect(page.getByTestId('update-available')).toHaveCount(0)
})
