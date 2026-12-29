import { Site } from './site.ts'
import { expect, test, type Page } from './test.ts'
import en from '../src/i18n/en.json' with { type: 'json' }
import zh from '../src/i18n/zh-Hant.json' with { type: 'json' }

// The site opened for the first time, every level downloaded, and then no connection, all in one visit. Before 30 December
// 2026 every lesson said 「無法載入內容」 until the site was reloaded: the service worker did not serve the page that had
// installed it. (With a server of its own that can be down; setOffline as well.)

test.describe('the first visit', () => {
  test.use({ serviceWorkers: 'allow' })
  test.setTimeout(120_000)
  let site: Site
  let url: string
  test.beforeEach(async () => {
    site = new Site()
    url = await site.start()
  })
  test.afterEach(() => site.stop())

  const start = (page: Page, lang: 'en' | 'zh-Hant' = 'en') =>
    page.addInitScript((l) => {
      if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: l, unlockAll: true, reader: 'other' }, version: 1 }))
    }, lang)
  /** Another page of the site, without loading it anew. */
  const open = (page: Page, route: string) => page.evaluate((r) => void (location.hash = `#/${r}`), route)
  const mark = (page: Page) => page.evaluate(() => void Object.assign(window, { samePage: true }))
  const same = (page: Page) => page.evaluate(() => (window as { samePage?: boolean }).samePage === true)

  /** One thing of each kind in every level, never opened before. */
  async function everythingOpens(page: Page) {
    for (const [level, lesson] of [['N5', 9], ['N4', 12], ['N3', 40], ['N2', 60], ['N1', 101]] as const) {
      await open(page, `level/${level}/vocab/${lesson}`)
      await expect(page.locator('main h1'), level).toContainText(level, { timeout: 5000 })
      await expect(page.getByTestId('practice').first()).toBeVisible({ timeout: 5000 })
      for (const kind of ['vocab', 'grammar', 'kanji']) {
        await open(page, `practice/${level}/${kind}/7`)
        await expect(page.getByTestId('question'), `${level} ${kind}`).toBeVisible({ timeout: 5000 })
      }
    }
    for (const route of ['search?q=taberu', 'list/kanji', 'topic/particles?level=N5', 'conjugation', 'progress', 'level/N1/reading/short']) {
      await open(page, route)
      await expect(page.locator('main h1'), route).toBeVisible({ timeout: 5000 })
    }
    await expect(page.getByTestId('load-failed')).toHaveCount(0)
  }

  test('download all levels, go offline: every lesson opens without a reload', async ({ page, context }) => {
    await start(page, 'zh-Hant')
    await page.goto(`${url}#/settings`)
    await mark(page)
    await page.getByTestId('offline-download').click()
    await expect(page.getByTestId('offline-saved')).toHaveText(zh['offline.all'], { timeout: 90_000 })
    // At this very moment the connection goes away.
    site.down = true
    await context.setOffline(true)
    await everythingOpens(page)
    expect(await same(page)).toBe(true)
    await context.setOffline(false)
  })

  test('nothing is called saved before the app itself is; the download waits for it', async ({ page, context }) => {
    let go = () => {}
    const held = new Promise<void>((ok) => (go = ok))
    // One file of N5 is slow: the service worker cannot finish installing.
    site.hold = (file) => (/^assets\/n5\/reading/.test(file) ? held : undefined)
    await start(page)
    await page.goto(`${url}#/settings`)
    const saved = page.getByTestId('offline-saved')
    await expect(saved).toHaveText(en['offline.saving'])
    await page.getByTestId('offline-download').click()
    await expect(page.getByTestId('offline-progress')).toContainText('99%', { timeout: 60_000 })
    await expect(saved).toHaveText(en['offline.saving'])
    go()
    await expect(saved).toHaveText(en['offline.all'], { timeout: 30_000 })
    site.down = true
    await context.setOffline(true)
    await open(page, 'practice/N5/vocab/9')
    await expect(page.getByTestId('question')).toBeVisible({ timeout: 5000 })
    await context.setOffline(false)
  })

  test('the app could not be saved: Settings says so, and the button tries again', async ({ page }) => {
    let refuse = true
    site.refuse = (file) => (refuse && /^assets\/n5\/reading/.test(file) ? 1 : undefined)
    await start(page)
    await page.goto(`${url}#/settings`)
    await expect(page.getByTestId('offline-saved')).toHaveText(en['offline.nothing'], { timeout: 30_000 })
    await expect(page.getByRole('alert')).toHaveText(en['offline.failed'])
    refuse = false
    await page.getByTestId('offline-download').click()
    await expect(page.getByTestId('offline-saved')).toHaveText(en['offline.all'], { timeout: 90_000 })
  })

  test('only N5 is saved by itself; the lesson pages of N5 open offline without a reload', async ({ page, context }) => {
    await start(page)
    await page.goto(url)
    await mark(page)
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    site.down = true
    await context.setOffline(true)
    await open(page, 'practice/N5/grammar/4')
    await expect(page.getByTestId('question')).toBeVisible({ timeout: 5000 })
    await open(page, 'settings')
    await expect(page.getByTestId('offline-saved')).toHaveText('Saved now: N5')
    expect(await same(page)).toBe(true)
    await context.setOffline(false)
  })

  test('an update still waits for the learner, also on the first visit', async ({ page }) => {
    site.old = true
    await start(page)
    await page.goto(`${url}#/practice/N5/vocab/2`)
    await mark(page)
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    await page.getByTestId('question').click({ position: { x: 5, y: 5 } })
    site.old = false
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update())
    const waits = () => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())!.waiting)
    await expect.poll(waits, { timeout: 30_000 }).toBe(true)
    await page.waitForTimeout(1500)
    // The exercise is where it was, and the new version waits.
    expect(await same(page)).toBe(true)
    expect(await waits()).toBe(true)
    await open(page, '')
    await page.getByTestId('update-apply').click()
    await page.waitForFunction(() => !(window as { samePage?: boolean }).samePage)
    await expect.poll(waits).toBe(false)
  })

  test('a page reloaded past the saved copy (Ctrl+F5) is served from it again', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'reloading past the copy needs the tools of Chrome')
    await start(page)
    await page.goto(url)
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    const cdp = await context.newCDPSession(page)
    await cdp.send('Page.reload', { ignoreCache: true })
    await page.waitForLoadState('load')
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    site.down = true
    await context.setOffline(true)
    await open(page, 'practice/N5/kanji/4')
    await expect(page.getByTestId('question')).toBeVisible({ timeout: 5000 })
    await context.setOffline(false)
  })
})
