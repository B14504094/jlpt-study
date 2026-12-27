import { expect, test, type Page } from './test.ts'
import { unfold } from './builder.ts'
import en from '../src/i18n/en.json' with { type: 'json' }

// With the service worker on: the first visit saves the app and N5 only; a level is saved when it is first opened;
// Settings saves the rest. And which pages load the judged answer options at all: only those that ask questions.

const start = (page: Page) =>
  page.addInitScript(() => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en', unlockAll: true }, version: 1 }))
  })

/** How many files are saved, by folder (`shell` for the rest). */
const saved = (page: Page) =>
  page.evaluate(async () => {
    const n: Record<string, number> = { shell: 0, n5: 0, n4: 0, n3: 0, n2: 0, n1: 0 }
    for (const name of await caches.keys()) for (const r of await (await caches.open(name)).keys()) n[/\/assets\/(n[1-5])\/(?!outline-|path-)/.exec(r.url)?.[1] ?? 'shell']++
    return n
  })

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' })
  test.setTimeout(120_000)

  test('a first visit saves the app and N5; N5, Home and Search work offline, another level says why not', async ({ page, context }) => {
    await start(page)
    await page.goto('./#/')
    await page.evaluate(() => navigator.serviceWorker.ready)
    const n = await saved(page)
    // Every file of N5 (each has several lessons).
    expect(n.n5).toBeGreaterThan(15)
    expect([n.n4, n.n3, n.n2, n.n1]).toEqual([0, 0, 0, 0])
    await page.reload()
    await context.setOffline(true)
    await page.reload()
    await expect(page.getByTestId('level-N1')).toBeVisible()
    await page.goto('./#/practice/N5/vocab/2')
    await expect(page.getByTestId('question')).toBeVisible()
    await page.goto('./#/search?q=taberu')
    await expect(page.getByTestId('search-missing')).toContainText('N4, N3, N2, N1')
    await expect(page.locator('main')).toContainText('食')
    await page.goto('./#/level/N2/vocab/1')
    // (It is asked for four times first, with longer and longer waits.)
    await expect(page.getByTestId('load-failed')).toBeVisible({ timeout: 30_000 })
    await context.setOffline(false)
  })

  test('the lists work offline: the saved levels on a first visit, every level once the lists were opened', async ({ page, context }) => {
    await start(page)
    await page.goto('./#/')
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.reload()
    await context.setOffline(true)
    const levelsShown = () => page.$$eval('[data-testid="list-row"] td[data-col="level"]', (tds) => new Set(tds.map((td) => td.textContent)).size)
    for (const kind of ['vocab', 'kanji', 'grammar']) {
      await page.goto(`./#/list/${kind}`)
      await expect(page.getByTestId('list-missing')).toContainText('N4, N3, N2, N1')
      await expect(page.getByTestId('list-row').first()).toHaveAttribute('data-id', /^n5-/)
      // The sheet names the levels that are on it.
      await expect(page.getByTestId('list-print-level')).toHaveText('Level: N5')
      // A level that is not saved: said so, not 『nothing matches』; back to N5 the list is there.
      await page.getByTestId('list-level').selectOption('N1')
      await expect(page.getByTestId('list-missing')).toContainText(': N1.')
      await expect(page.getByTestId('list-empty')).toHaveCount(0)
      await page.getByTestId('list-level').selectOption('N5')
      await expect(page.getByTestId('list-row').first()).toBeVisible()
      await expect(page.getByTestId('list-missing')).toHaveCount(0)
    }
    await context.setOffline(false)
    await page.reload()
    await page.goto('./#/list/vocab')
    await expect(page.getByTestId('list-row').first()).toBeVisible()
    await expect(page.getByTestId('list-missing')).toHaveCount(0)
    expect((await saved(page)).n1).toBe(1)
    await context.setOffline(true)
    await page.reload()
    for (const kind of ['vocab', 'kanji', 'grammar']) {
      await page.goto(`./#/list/${kind}`)
      await unfold(page, 'list-filters')
      await page.getByTestId('list-sort').selectOption('reading')
      expect(await levelsShown(), kind).toBe(5)
      await expect(page.getByTestId('list-missing')).toHaveCount(0)
    }
    await context.setOffline(false)
  })

  test('opening a level saves all of it', async ({ page, context }) => {
    await start(page)
    await page.goto('./#/level/N4')
    await page.evaluate(() => navigator.serviceWorker.ready)
    const all = await page.evaluate(() => fetch('offline.json').then((r) => r.json() as Promise<Record<string, { files: string[] }>>))
    expect(all.N4.files.length).toBeGreaterThan(15)
    await expect.poll(async () => (await saved(page)).n4, { timeout: 60_000 }).toBe(all.N4.files.length)
    expect((await saved(page)).n3).toBe(0)
    await page.reload()
    await context.setOffline(true)
    await page.goto('./#/practice/N4/grammar/9')
    await expect(page.getByTestId('question')).toBeVisible()
    await page.goto('./#/level/N4/kanji/7')
    await expect(page.locator('main h1')).toBeVisible()
    await expect(page.getByTestId('load-failed')).toHaveCount(0)
    await context.setOffline(false)
  })

  test('Settings downloads every level, showing the size, and then says so', async ({ page, context }) => {
    await start(page)
    await page.goto('./#/settings')
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.reload()
    const button = page.getByTestId('offline-download')
    await expect(button).toHaveText(/^Download all levels for offline use \(\d+\.\d MB\)$/)
    const mb = Number(/([\d.]+) MB/.exec(await button.innerText())![1])
    expect(mb).toBeGreaterThan(5)
    expect(mb).toBeLessThan(10)
    await expect(page.getByTestId('offline-saved')).toHaveText('Saved now: N5')
    await button.click()
    await expect(page.getByTestId('offline-saved')).toHaveText(en['offline.all'], { timeout: 90_000 })
    await expect(button).toHaveCount(0)
    await context.setOffline(true)
    await page.goto('./#/practice/N1/kanji/100')
    await expect(page.getByTestId('question')).toBeVisible()
    // The verbs for the drill come from the saved lessons: their own file is not in the copy.
    expect(await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (c) => (await (await caches.open(c)).keys()).map((r) => r.url)))).flat().filter((u) => /\/n[1-4]\/conj-/.test(u)))).toEqual([])
    await page.evaluate(() => localStorage.setItem('jlpt.drill.v1', JSON.stringify({ state: { levels: ['N1'] }, version: 0 })))
    await page.goto('./#/conjugation/drill')
    await page.reload()
    await expect(page.getByTestId('drill-words')).toContainText(/\d/, { timeout: 5000 })
    await page.goto('./#/conjugation/drill/run')
    await expect(page.getByTestId('question')).toBeVisible({ timeout: 5000 })
    await context.setOffline(false)
  })
})

test('lists, lesson pages and Search load no answer options; practice loads its own lessons’ only', { tag: '@live' }, async ({ page }) => {
  await start(page)
  const options: string[] = []
  page.on('request', (r) => {
    const m = /\/assets\/(n\d\/\w+-options-\d+-\d+)-/.exec(r.url())
    if (m) options.push(m[1])
  })
  for (const route of ['list/vocab?level=N5', 'list/grammar?level=N5', 'list/kanji?level=N5', 'level/N5/vocab/2', 'level/N5/grammar/2', 'level/N5/kanji/2', 'word/n5-v-0323', 'grammar/n5-g-010', 'kanji/n5-k-010', 'search?q=taberu']) {
    await page.goto(`./#/${route}`)
    await expect(page.locator('main h1').first()).toBeVisible()
    await page.waitForLoadState('networkidle')
    expect(options, route).toEqual([])
  }
  await page.goto('./#/practice/N5/grammar/2')
  await expect(page.getByTestId('question')).toBeVisible()
  // One file, which has lesson 2 in it.
  expect(options).toHaveLength(1)
  const [, first, last] = /^n5\/grammar-options-(\d+)-(\d+)$/.exec(options[0])!.map(Number)
  expect(first).toBeLessThanOrEqual(2)
  expect(last).toBeGreaterThanOrEqual(2)
})

test('a page whose file does not load says so and can be tried again', async ({ page }) => {
  await start(page)
  await page.route(/\/assets\/Settings-/, (r) => r.abort())
  await page.goto('./#/settings')
  await expect(page.getByTestId('load-failed')).toBeVisible({ timeout: 30_000 })
  await page.unroute(/\/assets\/Settings-/)
  await page.getByTestId('load-failed').getByRole('button').click()
  await expect(page.getByRole('heading', { name: en['settings.title'] })).toBeVisible()
})
