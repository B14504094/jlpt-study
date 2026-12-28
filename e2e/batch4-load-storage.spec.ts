import { expect, test, type Page } from './test.ts'
import en from '../src/i18n/en.json' with { type: 'json' }
import { clearSources, pick } from './builder.ts'

// Regression tests for M-076 (content pages waited for whole-level data and 1.5 MB of web fonts:
// LCP 11-21 s on a phone) and M-062 / M-077 (a refused storage write was silent and stalled the page).

// The service worker precaches every lesson in the background; only the page's own requests count here.
test.use({ serviceWorkers: 'block' })

/**
 * The script files a page fetches, with their sizes. Every body is awaited before counting: a body still
 * arriving when the check ran used to count as nothing, so the total changed with the machine's load.
 */
function scriptSizes(page: Page) {
  const bodies: Promise<{ url: string; bytes: number }>[] = []
  page.on('response', (r) => {
    const url = r.url()
    if (/\.(js|woff2?)(\?|$)|\/assets\/.*\.json$/.test(url)) bodies.push(r.body().then((b) => ({ url, bytes: b.length }), () => ({ url, bytes: 0 })))
  })
  return async () => {
    const sizes = await Promise.all(bodies)
    const js = sizes.filter((s) => !/\.woff2?/.test(s.url)).reduce((n, s) => n + s.bytes, 0)
    return { sizes, js, list: sizes.map((s) => `${s.url.replace(/.*\//, '')} ${s.bytes}`).join('\n') }
  }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en' }, version: 1 }))
  })
})

test('an N1 vocabulary lesson loads that lesson, not the whole level, and no web fonts', async ({ page }) => {
  const measure = scriptSizes(page)
  await page.goto('./#/level/N1/vocab/1')
  await expect(page.getByTestId('practice').first()).toBeVisible()
  await page.waitForLoadState('networkidle')
  const { sizes, js, list } = await measure()
  expect(sizes.filter((s) => /\.woff2?/.test(s.url)).map((s) => s.url)).toEqual([])
  // The app shell is about 0.75 MB; the whole N1 level was another 5 MB.
  expect(js, list).toBeLessThan(1_500_000)
})

test('a grammar point of N1 loads only its own lesson', async ({ page }) => {
  const measure = scriptSizes(page)
  await page.goto('./#/grammar/n1-g-010')
  await expect(page.locator('h1').first()).toBeVisible()
  await page.waitForLoadState('networkidle')
  const { js, list } = await measure()
  // 28 December 2026, every file counted: the app shell is 1.06 MB, the N1 outline and the lessons of one file
  // 0.47 MB, so 1.53 MB in all. (It was 1.85 MB with the outlines of N2 and N3, only for the names of its links to
  // similar grammar: those come with the lesson now.) The whole N1 level would add another 5 MB.
  expect(js, list).toBeLessThan(1_600_000)
  expect(list.match(/^outline/gm)).toHaveLength(1)
  // The links are there all the same.
  await expect(page.getByTestId('similar').getByTestId('point-row')).not.toHaveCount(0)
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

// The conjugation drill, Mistakes and Review loaded every level and topic (14.9 MB of scripts, over 5 s on the
// live site); the quiz builder loaded a lesson's whole level, the easier levels whole for a conjugation form, and
// the easier levels' kanji words even with no kanji asked about. Measured 10 December 2026, the app shell being
// 1.08 MB: the drill 1.20 MB, an empty Mistakes or Review page 1.09 MB, one N1 lesson in the builder +3.93 MB
// (was +6.53 MB), the N3 て-form +2.64 MB (was +4.41 MB).
const progress = (state: object) =>
  `localStorage.setItem('jlpt.progress.v1', ${JSON.stringify(JSON.stringify({ state, version: 1 }))})`

test('the conjugation drill loads only the verbs and adjectives of its levels', async ({ page }) => {
  const measure = scriptSizes(page)
  await page.goto('./#/conjugation/drill')
  await expect(page.getByTestId('drill-words')).toContainText(/\d+ verbs/)
  await page.waitForLoadState('networkidle')
  const setup = await measure()
  expect(setup.js, setup.list).toBeLessThan(1_350_000)
  await page.getByTestId('drill-start').click()
  await expect(page.getByTestId('question')).toBeVisible()
  await page.waitForLoadState('networkidle')
  const run = await measure()
  expect(run.js, run.list).toBeLessThan(1_350_000)
})

test('Mistakes and Review load only the levels of their items', { tag: '@live' }, async ({ page }) => {
  const measure = scriptSizes(page)
  await page.goto('./#/mistakes')
  await expect(page.getByTestId('mistakes-none')).toBeVisible()
  await page.goto('./#/review')
  await expect(page.getByText(en['review.none'])).toBeVisible()
  await page.waitForLoadState('networkidle')
  const empty = await measure()
  expect(empty.js, empty.list).toBeLessThan(1_250_000)

  // One N5 word missed and due: the N5 level only (about 1 MB), not N4 to N1.
  await page.evaluate(progress({ mistakes: { 'n5-v-0001': { n: 1, at: 1 } }, cards: { 'n5-v-0001': { ef: 2.5, iv: 1, reps: 1, due: 0, lapses: 0 } } }))
  const measure2 = scriptSizes(page)
  await page.reload()
  await page.goto('./#/mistakes')
  await expect(page.getByTestId('mistakes-list')).toBeVisible()
  await page.goto('./#/review')
  await expect(page.getByTestId('review-start')).toBeVisible()
  await page.waitForLoadState('networkidle')
  const one = await measure2()
  expect(one.js, one.list).toBeLessThan(2_400_000)
})

test('the quiz builder loads a lesson’s level, not the easier levels or their kanji words', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en', unlockAll: true }, version: 1 })))
  await page.goto('./#/quiz?level=N5')
  await expect(page.getByTestId('quiz-start')).toBeEnabled()
  await clearSources(page)
  await page.waitForLoadState('networkidle')
  for (const [level, key, cap] of [
    ['N1', 'vocab:N1:1', 4_300_000],
    ['N3', 'conj:N3:te', 3_000_000],
  ] as const) {
    const measure = scriptSizes(page)
    await pick(page, [key])
    expect(key).toContain(level)
    await expect(page.getByTestId('quiz-start')).toBeEnabled()
    await page.waitForLoadState('networkidle')
    const { js, list } = await measure()
    expect(js, `${key}\n${list}`).toBeLessThan(cap)
    await page.getByTestId('quick-clear').click()
  }
})

// Search loaded every lesson of every level (738 files, 15 MB) before it could answer. It now loads a compact index
// per level (about 0.6 MB gzipped for all five) and the full words and kanji only of the results shown.
test('Search loads a compact index, not every lesson, and answers within a second', { tag: '@live' }, async ({ page }) => {
  const { gzipSync } = await import('node:zlib')
  await page.goto('./')
  await page.waitForLoadState('networkidle')
  // From here on: what opening Search and searching costs (the app shell is already loaded).
  const bodies: Promise<{ url: string; gz: number }>[] = []
  page.on('response', (r) => {
    if (/\.js(\?|$)|\/assets\/.*\.json$/.test(r.url())) bodies.push(r.body().then((b) => ({ url: r.url(), gz: gzipSync(b).length }), () => ({ url: r.url(), gz: 0 })))
  })
  await page.goto('./#/search')
  await expect(page.getByTestId('search-input')).toBeVisible()
  await page.waitForLoadState('networkidle')

  const started = Date.now()
  await page.getByTestId('search-input').fill('taberu')
  await expect(page.getByTestId('search-vocab')).toBeVisible()
  expect(Date.now() - started, 'results after typing (ms)').toBeLessThan(1000)
  // 食べる as the index row has it, or as the full card shows it with furigana (食たべる).
  await expect(page.getByTestId('search-vocab')).toContainText(/食(た)?べる/)
  // The words shown get their full cards.
  await expect(page.getByTestId('search-vocab').getByTestId('search-index-row')).toHaveCount(0)
  await page.waitForLoadState('networkidle')

  const files = await Promise.all(bodies)
  const gz = files.reduce((n, f) => n + f.gz, 0)
  const list = files.map((f) => `${f.url.replace(/.*\//, '')} ${f.gz}`).join('\n')
  expect(files.length, list).toBeLessThan(30)
  expect(gz, list).toBeLessThan(1_000_000)
})

// The lists of every level loaded every lesson (about 730 files) before the first row. They are made from the same index
// as Search: one file per level, none of the lessons.
test('the lists load the index of their levels, not the lessons', async ({ page }) => {
  const { gzipSync } = await import('node:zlib')
  await page.goto('./')
  await page.waitForLoadState('networkidle')
  const bodies: Promise<{ url: string; gz: number }>[] = []
  page.on('response', (r) => {
    if (/\.js(\?|$)|\/assets\/.*\.json$/.test(r.url())) bodies.push(r.body().then((b) => ({ url: r.url(), gz: gzipSync(b).length }), () => ({ url: r.url(), gz: 0 })))
  })
  const open = async (route: string, entries: number) => {
    await page.goto(`./#/list/${route}`)
    // The list before stays on the page while the next one loads: wait for this one's rows, all of them counted.
    await expect(page.locator(`[data-testid="list-table"][data-kind="${route.split('?')[0]}"]`)).toBeVisible()
    await expect.poll(async () => Math.max(...(await page.getByTestId('list-count').innerText()).match(/\d+/g)!.map(Number))).toBeGreaterThan(entries)
    const files = await Promise.all(bodies)
    const data = files.map((f) => /\/assets\/(n[1-5]\/[\w-]+?)-[\w-]{8}\.js(?:on)?$/.exec(f.url)?.[1]).filter((f) => f !== undefined)
    return { files, data, gz: files.reduce((n, f) => n + f.gz, 0), list: files.map((f) => `${f.url.replace(/.*\/assets\//, '')} ${f.gz}`).join('\n') }
  }
  // One level: its index (55 kB gzipped at N5) and the page's own code.
  const one = await open('vocab?level=N5', 600)
  expect(one.data, one.list).toEqual(['n5/search'])
  expect(one.gz, one.list).toBeLessThan(100_000)
  // Every level: the other four; the kanji and grammar lists need nothing more.
  const all = await open('vocab', 5000)
  expect([...all.data].sort(), all.list).toEqual(['n1/search', 'n2/search', 'n3/search', 'n4/search', 'n5/search'])
  expect(all.files.length, all.list).toBeLessThan(15)
  expect(all.gz, all.list).toBeLessThan(750_000)
  await open('kanji', 1500)
  const last = await open('grammar', 500)
  expect(last.files.length, last.list).toBe(all.files.length)
})

test('Search answers a query in the link as soon as the index is in, with kanji and topics too', async ({ page }) => {
  await page.goto('./#/search?q=%E9%A3%9F')
  await expect(page.getByTestId('search-kanji').getByText('食').first()).toBeVisible()
  // The kanji itself comes before the words written with it.
  const order = await page.getByTestId('search-results').locator('section').evaluateAll((s) => s.map((x) => x.getAttribute('data-testid')))
  expect(order[0]).toBe('search-kanji')
  await expect(page.getByTestId('search-vocab')).toContainText(/食(た)?べる/)
  await page.getByTestId('search-input').fill('particles')
  await expect(page.getByTestId('search-topics').getByTestId('search-topic-row').first()).toHaveAttribute('href', /#\/topic\/particles\?level=N5/)
})
