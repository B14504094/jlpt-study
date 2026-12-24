import { Site } from './site.ts'
import { expect, test, type Page } from './test.ts'

// Lessons come in files of several. Before (24 December 2026) one practice session of N1 asked for 287 files, the
// placement test for 910 and an offline copy of N1 for 688, and GitHub Pages answers 429 after several hundred.

const settings = (page: Page, more: object = {}) =>
  page.addInitScript(
    (s) => {
      if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', s)
    },
    JSON.stringify({ state: { lang: 'en', unlockAll: true, reader: 'other', ...more }, version: 1 }),
  )
const TYPES = 'meaning,kanjiReading,kanjiWriting,context,typedReading,grammarFill,order,pattern,kanji,odd,synonym,typedCloze,build,spot,transform,parts,write,mistake,similar,usage,partner,sameKanji,life'
const quiz = (sources: string, n: number | 'all' = 10) => `quiz/take/5?src=${sources}&types=${TYPES}&n=${n}&order=mixed&mode=practice&v=3&rd=other&seed=5`

const press = (id: string) => async (page: Page) => {
  await page.getByTestId(id).click()
  await expect(page.getByTestId(id)).toHaveCount(0)
}
const pressStart = async (page: Page) => {
  await page.locator('main').getByRole('button', { name: /^Start/ }).first().click()
  await expect(page.getByTestId('question')).toBeVisible()
}
const question = (page: Page) => expect(page.getByTestId('question')).toBeVisible()

test.describe('a first visit asks for few files', () => {
  test.use({ serviceWorkers: 'block' })
  // No page may ask for more than 60 files; each has its own limit a little above what it asks for now.
  const pages: [name: string, route: string, limit: number, ready: (page: Page) => Promise<void>][] = [
    ['a word lesson', 'level/N1/vocab/5', 12, (page) => expect(page.getByTestId('practice').first()).toBeVisible()],
    ['a grammar lesson', 'level/N1/grammar/5', 12, (page) => expect(page.getByTestId('practice').first()).toBeVisible()],
    ['a kanji lesson', 'level/N1/kanji/5', 12, (page) => expect(page.getByTestId('practice').first()).toBeVisible()],
    ['practice of N1 vocabulary 5', 'practice/N1/vocab/5', 12, question],
    ['practice of N1 kanji 100', 'practice/N1/kanji/100', 14, question],
    ['a speed round', 'speed/N1/vocab/5', 12, (page) => expect(page.locator('main h1')).toBeVisible()],
    ['a quiz on one lesson', quiz('vocab:N1:5'), 14, pressStart],
    ['a review on the N1 path', 'level/N1/review/3', 30, pressStart],
    ['the N1 checkpoint', 'checkpoint/N1', 45, press('checkpoint-start')],
    ['the N1 mock exam', 'mock/N1', 50, press('mock-start')],
    ['the placement test', 'placement', 50, press('placement-start')],
    ['a quiz on all of N1', quiz('vocab:N1:1-137,grammar:N1:1-17,kanji:N1:1-123', 'all'), 60, pressStart],
  ]
  for (const [name, route, limit, ready] of pages)
    test(`${name}: at most ${limit}`, async ({ page }) => {
      expect(limit).toBeLessThanOrEqual(60)
      await settings(page)
      const files: string[] = []
      page.on('request', (r) => files.push(r.url().replace(/.*\/jlpt-study\//, '')))
      await page.goto(`./#/${route}`)
      await ready(page)
      await page.waitForLoadState('networkidle')
      expect(files.length, files.join('\n')).toBeLessThanOrEqual(limit)
    })
})

test.describe('a file that does not come', () => {
  test.use({ serviceWorkers: 'block' })
  const pack = /\/assets\/n1\/vocab-\d+-\d+-/
  /** Answers 429 the first `times` times. */
  async function refuse(page: Page, file: RegExp, times: number) {
    const asked: number[] = []
    await page.route(file, (r) => {
      asked.push(Date.now())
      return asked.length <= times ? r.fulfill({ status: 429, headers: { 'retry-after': '1' }, body: 'Rate limit exceeded' }) : r.continue()
    })
    return asked
  }

  test('twice 429, then it loads: the page waits, says so, and shows the lesson', async ({ page }) => {
    await settings(page)
    const asked = await refuse(page, pack, 2)
    await page.goto('./#/level/N1/vocab/5')
    await expect(page.getByText('Trying again…')).toBeVisible()
    await expect(page.getByTestId('practice').first()).toBeVisible({ timeout: 20_000 })
    expect(asked).toHaveLength(3)
    expect(asked[1] - asked[0]).toBeGreaterThanOrEqual(950)
    expect(asked[2] - asked[1]).toBeGreaterThan(asked[1] - asked[0])
  })

  test('four times 429: the message, and its button asks for the file again without a new page', async ({ page }) => {
    await settings(page, { lang: 'zh-Hant' })
    const asked = await refuse(page, pack, 4)
    await page.goto('./#/level/N1/vocab/5')
    const failed = page.getByTestId('load-failed')
    await expect(failed).toBeVisible({ timeout: 30_000 })
    await expect(failed).toContainText('無法載入內容')
    expect(asked).toHaveLength(4)
    await page.evaluate(() => Object.assign(window, { samePage: true }))
    await failed.getByRole('button', { name: '再試一次' }).click()
    await expect(page.getByTestId('practice').first()).toBeVisible()
    expect(asked).toHaveLength(5)
    expect(await page.evaluate(() => 'samePage' in window)).toBe(true)
  })

  test('the code of a page', async ({ page }) => {
    await settings(page)
    await page.goto('./#/')
    await expect(page.getByTestId('level-N1')).toBeVisible()
    const asked = await refuse(page, /\/assets\/Settings-.*\.js/, 2)
    await page.goto('./#/settings')
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible({ timeout: 20_000 })
    expect(asked.length).toBeGreaterThanOrEqual(3)
  })

  test('the options of a test, after its start button', async ({ page }) => {
    await settings(page)
    await page.goto('./#/checkpoint/N5')
    await refuse(page, /\/assets\/n5\/vocab-options-/, 1)
    await page.getByTestId('checkpoint-start').click()
    await expect(page.getByText('Trying again…')).toBeVisible()
    await expect(page.getByTestId('checkpoint-start')).toHaveCount(0, { timeout: 20_000 })
  })

  for (const [name, file] of [
    ['script', /\/assets\/index-.*\.js/],
    ['style', /\/assets\/index-.*\.css/],
  ] as const) {
    test(`the app’s own ${name}: it still starts`, async ({ page }) => {
      await settings(page)
      const asked = await refuse(page, file, 2)
      await page.goto('./#/')
      await expect(page.getByTestId('level-N1')).toBeVisible({ timeout: 20_000 })
      await expect(page.getByTestId('level-N1')).toHaveCSS('box-sizing', 'border-box')
      expect(asked.length).toBeGreaterThanOrEqual(3)
    })
  }

  test('the app’s own script never comes: a message and a button instead of an empty page', async ({ page }) => {
    await settings(page, { lang: 'zh-Hant' })
    await page.route(/\/assets\/index-.*\.js/, (r) => r.abort())
    await page.goto('./#/')
    const failed = page.getByTestId('start-failed')
    await expect(failed).toContainText('無法載入內容', { timeout: 30_000 })
    await page.unroute(/\/assets\/index-.*\.js/)
    await failed.getByRole('button', { name: '再試一次' }).click()
    await expect(page.getByTestId('level-N1')).toBeVisible()
  })
})

test.describe('the offline copy', () => {
  test.use({ serviceWorkers: 'allow' })
  test.setTimeout(150_000)
  let site: Site
  let url: string
  test.beforeEach(async () => {
    site = new Site()
    url = await site.start()
  })
  test.afterEach(() => site.stop())

  const list = (page: Page) => page.evaluate(() => fetch('offline.json').then((r) => r.json() as Promise<Record<string, { files: string[] }>>))
  const cached = (page: Page, level: string) =>
    page.evaluate(async (l) => (await (await caches.open('jlpt-levels')).keys()).map((r) => r.url.replace(/.*\/assets\//, '')).filter((f) => f.startsWith(`${l}/`)), level)
  /** Home, with the service worker in charge. */
  const home = async (page: Page) => {
    await settings(page)
    await page.goto(url)
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.reload()
    await expect(page.getByTestId('level-N1')).toBeVisible()
  }

  test('all of N1 is at most 80 files', async ({ page }) => {
    await home(page)
    const n1 = (await list(page)).N1.files
    const at = Date.now()
    await page.goto(`${url}#/level/N1`)
    await expect.poll(async () => (await cached(page, 'n1')).length, { timeout: 60_000 }).toBe(n1.length)
    // (With its outline and path, which come with the app.)
    expect(site.data('n1').length).toBeLessThanOrEqual(80)
    expect(site.data('n1', at).length).toBeLessThanOrEqual(n1.length + 5)
  })

  test('saving slows down after a 429 and goes on to the end', async ({ page }) => {
    await home(page)
    const n4 = (await list(page)).N4.files
    let n = 0
    let refused = 0
    site.refuse = (file) => {
      if (!file.startsWith('assets/n4/') || ++n !== n4.length - 6) return undefined
      refused = Date.now()
      return 3
    }
    await page.goto(`${url}#/level/N4`)
    await expect.poll(async () => (await cached(page, 'n4')).length, { timeout: 90_000 }).toBe(n4.length)
    // Nothing for as long as the server said (one more may have been on its way), then one file at a time.
    const later = site.data('n4', refused + 500)
    expect(later[0].at - refused).toBeGreaterThanOrEqual(2900)
    expect(later.length).toBeGreaterThan(3)
    for (const [i, x] of later.slice(1).entries()) expect(x.at - later[i].at).toBeGreaterThan(1500)
    await expect(page.getByTestId('load-failed')).toHaveCount(0)
  })

  test('N1 saved by the version before the packs works offline after the update, and a quiz goes on', async ({ page, context }) => {
    site.old = true
    await home(page)
    // Half-way through a quiz.
    await page.goto(`${url}#/${quiz('vocab:N1:5,kanji:N1:100', 20)}`)
    await pressStart(page)
    for (let i = 0; i < 3; i++) {
      const was = await page.getByTestId('question').innerText()
      await page.getByTestId('skip').click()
      if (await page.getByTestId('next').isVisible()) await page.getByTestId('next').click()
      await expect(page.getByTestId('question')).not.toHaveText(was)
    }
    const at = await page.getByTestId('question').innerText()
    // N1 as that version saved it: a script for each lesson, without what the packs have added to them.
    const count = await page.evaluate(async () => {
      const { N1 } = (await (await fetch('offline.json')).json()) as Record<string, { files: string[] }>
      const cache = await caches.open('jlpt-levels')
      for (const r of await cache.keys()) await cache.delete(r)
      const script = (code: string) => new Response(code, { headers: { 'content-type': 'text/javascript' } })
      let n = 0
      for (const file of N1.files) {
        const r = await fetch(file)
        const pack = /^(.*)-(\d+)-(\d+)-\w{8}\.json$/.exec(file)
        if (!pack) {
          await cache.put(file.replace(/-[\w-]{8}\.js$/, '-OLDold_1.js'), script(await r.text()))
          n++
          continue
        }
        for (const [lesson, data] of Object.entries((await r.json()) as Record<string, Record<string, unknown> | Record<string, unknown>[]>)) {
          if (Array.isArray(data)) for (const x of data) delete x.words
          else for (const added of ['others', 'verbs', 'words']) delete data[added]
          await cache.put(`${pack[1]}-${lesson}-OLDold_1.js`, script(`export default JSON.parse(${JSON.stringify(JSON.stringify(data))})`))
          n++
        }
      }
      // The service worker saved the new files as they were read, some of them only now.
      for (let quiet = 0; quiet < 4; quiet++) {
        await new Promise((ok) => setTimeout(ok, 250))
        for (const r of await cache.keys()) if (!r.url.endsWith('-OLDold_1.js') && (await cache.delete(r))) quiet = 0
      }
      localStorage.setItem('jlpt.offline.v1', '["N1"]')
      return n
    })
    expect(count).toBeGreaterThan(600)
    expect((await cached(page, 'n1')).filter((f) => !f.endsWith('-OLDold_1.js'))).toEqual([])

    // The update comes; the learner applies it.
    site.old = false
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update())
    await expect(page.getByTestId('update-apply')).toBeVisible({ timeout: 30_000 })
    expect(await page.getByTestId('question').innerText()).toBe(at)
    await page.getByTestId('update-apply').click()
    await page.getByTestId('quiz-resume').click({ timeout: 30_000 })
    expect(await page.getByTestId('question').innerText()).toBe(at)

    // No connection, straight away: nothing new of N1 is needed.
    site.down = true
    await context.setOffline(true)
    for (const [route, id] of [
      ['level/N1/vocab/100', 'practice'],
      ['level/N1/grammar/12', 'practice'],
      ['level/N1/kanji/100', 'practice'],
      // (Its words: they come with the kanji now, and from their own lessons before.)
      ['kanji/n1-k-003', 'word-row'],
      // (Its words are from N3, which is not saved: the kanji shows without them.)
      ['kanji/n1-k-177', 'kanji-detail'],
      ['practice/N1/vocab/50', 'question'],
      ['practice/N1/grammar/9', 'question'],
      ['practice/N1/kanji/20', 'question'],
    ]) {
      await page.goto(`${url}#/${route}`)
      await expect(page.getByTestId(id).first(), route).toBeVisible()
    }
    await page.goto(`${url}#/checkpoint/N1`)
    await press('checkpoint-start')(page)
    await page.goto(`${url}#/settings`)
    await expect(page.getByTestId('offline-saved')).toContainText('N1')

    // Back online: the new files come one at a time, and the old ones stay until all are there.
    site.down = false
    await context.setOffline(false)
    await page.goto(`${url}#/`)
    await page.reload()
    const back = Date.now()
    // (It starts five seconds after the page. Before, Firefox finishes what the pages asked for without a connection.)
    const renewed = () => site.data('n1', back + 3000)
    await expect.poll(() => renewed().length, { timeout: 30_000 }).toBeGreaterThanOrEqual(3)
    const got = renewed()
    for (const [i, x] of got.slice(1).entries()) expect(x.at - got[i].at).toBeGreaterThan(1500)
    expect((await cached(page, 'n1')).filter((f) => f.endsWith('-OLDold_1.js'))).toHaveLength(count)
  })
})
