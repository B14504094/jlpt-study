import { expect, test, type Page } from './test.ts'
import { VERB_FORMS } from '../src/lib/conjugate.ts'

// Layout: what is centred is centred, what belongs in one row is level, a table on a phone fits or shows that it
// scrolls, a row that is a link is one all over, and the long conjugation page is a list that opens.

const start = (page: Page, settings: object = {}, collapsed = false) =>
  page.addInitScript(
    ({ settings, collapsed }) => {
      if (localStorage.getItem('jlpt.settings.v1')) return
      localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en', reader: 'other', unlockAll: true, ...settings }, version: 1 }))
      localStorage.setItem('jlpt.layout.v1', JSON.stringify({ state: { sideCollapsed: collapsed }, version: 1 }))
    },
    { settings, collapsed },
  )
const open = async (page: Page, route: string) => {
  await page.goto(`./#/${route}`)
  await expect(page.locator('main h1').first()).toBeAttached()
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
}
const box = async (page: Page, sel: string) => (await page.locator(sel).first().boundingBox())!
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

test.describe('computer', () => {
  test.use({ viewport: { width: 1452, height: 900 }, isMobile: false, hasTouch: false })

  test('a topic with its list closed is in the middle; with the list open it is where it was', async ({ page }) => {
    await start(page, {}, true)
    for (const width of [1024, 1280, 1452, 1920]) {
      await page.setViewportSize({ width, height: 900 })
      await open(page, 'topic/particles?level=N5')
      await expect(page.getByTestId('side-contents')).toBeHidden()
      const main = await box(page, 'main')
      expect(Math.abs(main.x - (width - main.x - main.width)), `${width}`).toBeLessThanOrEqual(2)
      expect(await sideways(page), `${width}`).toBeLessThanOrEqual(0)
      // The page gets no narrower than it was with the list open.
      await page.getByTestId('toggle-left').click()
      await expect(page.getByTestId('side-contents')).toBeVisible()
      const beside = await box(page, 'main')
      const list = await box(page, '[data-testid="column-left"]')
      expect([beside.x - list.x, list.width], `${width}`).toEqual([304, 256])
      expect(beside.width).toBeLessThanOrEqual(main.width)
      expect(await sideways(page), `${width}`).toBeLessThanOrEqual(0)
      await page.getByTestId('toggle-left').click()
    }
  })

  test('the button of the list is 44 by 44, open and closed', async ({ page }) => {
    await start(page)
    await open(page, 'topic/particles?level=N5')
    for (const expanded of ['true', 'false']) {
      await expect(page.getByTestId('toggle-left')).toHaveAttribute('aria-expanded', expanded)
      const { width, height } = await box(page, '[data-testid="toggle-left"]')
      expect([width, height], expanded).toEqual([44, 44])
      await page.getByTestId('toggle-left').click()
    }
  })

  test('opening and closing the list keeps the line being read at its height', async ({ page }) => {
    await start(page)
    // A width at which the text wraps differently with and without the list. (Not at the end of the page: it cannot scroll further.)
    await page.setViewportSize({ width: 1100, height: 800 })
    await open(page, 'topic/particles?level=N1')
    for (const share of [0.2, 0.3, 0.4, 0.55, 0.7]) {
      await page.evaluate((share) => window.scrollTo({ top: (document.documentElement.scrollHeight - innerHeight) * share, behavior: 'instant' }), share)
      // The first thing that starts below the header.
      await page.evaluate(() => {
        const first = [...document.querySelectorAll('main :is(p, h2, h3, tr, li)')].find((e) => e.getBoundingClientRect().top >= 64 && e.getBoundingClientRect().height > 0)
        document.querySelector('[data-reading]')?.removeAttribute('data-reading')
        first!.setAttribute('data-reading', '')
      })
      const top = () => page.evaluate(() => document.querySelector('[data-reading]')!.getBoundingClientRect().top)
      const before = await top()
      for (const how of ['button', 'key', 'button', 'key']) {
        if (how === 'button') await page.getByTestId('toggle-left').click()
        else await page.keyboard.press('[')
        await page.waitForTimeout(100)
        expect(Math.abs((await top()) - before), `${share} ${how}`).toBeLessThanOrEqual(2)
      }
    }
  })

  const SHORT = ['placement', 'speed/N5/vocab/2', 'kana/drill', 'kana/test', 'mock/N5', 'checkpoint/N5', 'review', 'mistakes']
  for (const lang of ['en', 'zh-Hant'])
    test(`a page with little on it is one column in the middle (${lang})`, async ({ page }) => {
      await start(page, { lang })
      for (const route of SHORT) {
        await open(page, route)
        for (const width of [1452, 1920]) {
          await page.setViewportSize({ width, height: 900 })
          // (Its data may have only just come, and drawn the page anew.)
          await expect(async () => {
            const column = await box(page, '.short-page')
            expect(column.width, route).toBe(640)
            expect(Math.abs(column.x - (width - column.x - column.width)), `${route} ${width}`).toBeLessThanOrEqual(2)
          }).toPass({ timeout: 15_000 })
          // Everything on the page is in it: the heading, the button to start and the links to the steps before and after.
          const outside = await page.evaluate(() => [...document.querySelectorAll('main :is(h1, h2, p, a, button)')].filter((e) => e.getBoundingClientRect().width > 0 && !e.closest('.short-page')).map((e) => e.textContent))
          expect(outside, route).toEqual([])
        }
      }
      await expect(page.locator('main h1')).toHaveCount(1)
    })

  test('a running test, and Review and Mistakes with something in them, keep their own width', async ({ page }) => {
    await start(page)
    await open(page, 'mock/N5')
    await expect(page.locator('.short-page')).toHaveCount(1)
    await page.locator('.short-page button').last().click()
    await expect(page.getByTestId('question').first()).toBeVisible()
    await expect(page.locator('.short-page')).toHaveCount(0)
    await page.evaluate(() =>
      localStorage.setItem('jlpt.progress.v1', JSON.stringify({ state: { mistakes: { 'n5-v-0001': { n: 1, at: 1 } }, cards: { 'n5-v-0001': { ef: 2.5, iv: 1, reps: 1, due: 0, lapses: 0 } } }, version: 5 })),
    )
    await page.reload()
    await open(page, 'mistakes')
    await expect(page.getByTestId('mistakes-list')).toBeVisible()
    await expect(page.locator('.short-page')).toHaveCount(0)
    await open(page, 'review')
    await expect(page.locator('main .bg-act').first()).toBeVisible()
    await expect(page.locator('.short-page')).toHaveCount(0)
  })

  test('the titles of a row of lessons are level', async ({ page }) => {
    for (const lang of ['zh-Hant', 'en']) {
      await start(page, { lang })
      for (const route of ['level/N5?tab=grammar', 'level/N3?tab=grammar', 'level/N4', 'level/N5?tab=reading', 'level/N3?tab=listening', 'learn']) {
        await open(page, route)
        await expect(page.locator('.rows').first()).toBeVisible()
        const apart = await page.evaluate(() => {
          const out: string[] = []
          let rows = 0
          for (const list of document.querySelectorAll('.rows')) {
            const at = [...list.children].map((li) => {
              const title = document.createRange()
              title.selectNodeContents((li.matches('a') ? li : li.querySelector('a'))!.firstElementChild!)
              return { row: li.getBoundingClientRect().top, title: title.getClientRects()[0].top, text: li.textContent!.slice(0, 20) }
            })
            for (let i = 0; i + 1 < at.length; i += 2) {
              if (Math.abs(at[i].row - at[i + 1].row) > 1) out.push(`not two columns: ${at[i].text}`)
              rows += 1
              if (Math.abs(at[i].title - at[i + 1].title) > 1.5) out.push(`${at[i].text} / ${at[i + 1].text}`)
            }
          }
          return rows ? out : ['no rows']
        })
        expect(apart, `${lang} ${route}`).toEqual([])
      }
    }
  })

  test('a row to another grammar point is a link all over, its arrow too, and the colour leaves room at the sides', async ({ page }) => {
    await start(page)
    await open(page, 'grammar/n5-g-001')
    const row = page.getByTestId('similar').locator('.line-row').first()
    const link = row.locator('a')
    await expect(link.locator('svg')).toBeVisible()
    const colour = () => link.evaluate((a) => getComputedStyle(a, '::before').backgroundColor)
    expect(await colour()).toBe('rgba(0, 0, 0, 0)')
    const r = (await row.boundingBox())!
    // At both ends, a little outside the words.
    for (const x of [r.x - 8, r.x + r.width + 8]) {
      await page.mouse.move(0, 0)
      await page.mouse.move(x, r.y + r.height / 2)
      await expect.poll(colour, `${x}`).not.toBe('rgba(0, 0, 0, 0)')
    }
    const href = (await link.getAttribute('href'))!
    await page.mouse.click(r.x + r.width - 6, r.y + r.height / 2)
    await expect(page).toHaveURL((url) => url.hash === href)
  })

  test('the speaker beside a word of a kanji still speaks and does not open the word', async ({ page }) => {
    await start(page)
    await open(page, 'kanji/n5-k-020')
    const row = page.getByTestId('word-row').first().locator('xpath=ancestor-or-self::*[contains(@class,"line-row")][1]')
    const url = page.url()
    await row.locator('button').click()
    expect(page.url()).toBe(url)
    const r = (await row.boundingBox())!
    await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2)
    await expect(page).toHaveURL(/#\/word\//)
  })
})

test.describe('phone', () => {
  test.use({ viewport: { width: 360, height: 640 } })

  test('three columns fit, and no word is cut', async ({ page }) => {
    await start(page, { lang: 'zh-Hant', reader: 'chinese' })
    for (const route of ['topic/particles?level=N5', 'topic/polite-plain?level=N5', 'topic/confusables?level=N1']) {
      await open(page, route)
      const table = page.locator('.side-scroll').first()
      await expect(table).toBeVisible()
      const m = await table.evaluate((el) => {
        const scroll = el.firstElementChild!
        const cells = [...el.querySelectorAll<HTMLElement>('td, th')].filter((c) => c.offsetWidth > 0)
        return {
          columns: el.querySelectorAll('th').length,
          wide: scroll.scrollWidth - scroll.clientWidth,
          // (A long reading over a short word may reach over the edge a little: ついきゅう over 追求.)
          cut: cells.filter((c) => c.scrollWidth > c.clientWidth + 4).map((c) => c.textContent),
          size: Math.min(...[...el.querySelectorAll('td [lang=ja]')].map((c) => parseFloat(getComputedStyle(c).fontSize))),
          small: Math.min(...cells.map((c) => parseFloat(getComputedStyle(c).fontSize))),
        }
      })
      expect(m, route).toEqual({ columns: 3, wide: 0, cut: [], size: 18, small: 16 })
      await expect(table).toHaveAttribute('data-more', '')
      expect(await sideways(page)).toBeLessThanOrEqual(0)
    }
  })

  test('a table that does not fit fades out at the side with more of it, until its end', async ({ page }) => {
    await start(page)
    await open(page, 'topic/keigo?level=N2')
    const table = page.locator('.side-scroll').first()
    const scroll = table.locator('> div')
    const faded = () => table.evaluate((el) => ['::before', '::after'].map((side) => getComputedStyle(el, side).opacity).join(' '))
    await expect.poll(faded).toBe('0 1')
    await scroll.evaluate((el) => el.scrollTo({ left: 60, behavior: 'instant' }))
    await expect.poll(faded).toBe('1 1')
    await scroll.evaluate((el) => el.scrollTo({ left: el.scrollWidth, behavior: 'instant' }))
    await expect.poll(faded).toBe('1 0')
    await scroll.evaluate((el) => el.scrollTo({ left: 0, behavior: 'instant' }))
    await expect.poll(faded).toBe('0 1')
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    // Wide enough: no fade.
    await page.setViewportSize({ width: 1100, height: 800 })
    await expect.poll(faded).toBe('0 0')
  })

  test('short pages are as wide as the screen allows', async ({ page }) => {
    await start(page)
    for (const [width, height] of [[360, 640], [820, 1100]]) {
      await page.setViewportSize({ width, height })
      await open(page, 'checkpoint/N5')
      const main = await page.locator('main').evaluate((e) => e.clientWidth - parseFloat(getComputedStyle(e).paddingLeft) - parseFloat(getComputedStyle(e).paddingRight))
      expect((await box(page, '.short-page')).width).toBeCloseTo(main, 0)
    }
  })

  test('every form is a closed row with its name, meaning and one example, and opens to all it had', async ({ page }) => {
    await start(page)
    await open(page, 'conjugation')
    for (const form of VERB_FORMS) {
      const row = page.getByTestId(`form-${form}`)
      await expect(row).not.toHaveAttribute('open')
      await expect(row.locator('summary h3')).toBeVisible()
      await expect(row.locator('summary')).toContainText('→')
      await expect(row.locator('.fold-body')).toBeHidden()
    }
    // (It was about 30,000 px long.)
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(17_000)
    const te = page.getByTestId('form-te')
    await te.locator('summary').tap()
    await expect(te.locator('.fold-body')).toBeVisible()
    for (const text of ['N5', 'Group 1', 'Group 2', 'Group 3', 'Exception', 'んで']) await expect(te).toContainText(text)
    await expect(te.locator('a[href*="/grammar/"]').first()).toBeVisible()
    await expect(page.getByTestId('form-ta').locator('.fold-body')).toBeHidden()
    await te.locator('summary').tap()
    await expect(te.locator('.fold-body')).toBeHidden()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
  })

  test('a link to a form opens it and goes to it', async ({ page }) => {
    await start(page)
    const there = async (form: string) => {
      const row = page.getByTestId(`form-${form}`)
      await expect(row.locator('.fold-body')).toBeVisible()
      await expect.poll(async () => Math.round((await row.boundingBox())!.y)).toBeGreaterThanOrEqual(50)
      await expect.poll(async () => Math.round((await row.boundingBox())!.y)).toBeLessThan(130)
    }
    // A page opened at a form; another form from there, and again after it was closed.
    await page.goto('./#/conjugation#form-passive')
    await there('passive')
    await page.goto('./#/conjugation#form-te')
    await there('te')
    // The lesson of a form links to it, also when the page showed only another level.
    await open(page, 'level/N4/conjugation/causativePassive')
    await page.getByTestId('lesson-reference').click()
    await there('causativePassive')
    await expect(page.getByTestId('form-te').locator('.fold-body')).toBeHidden()
  })
})
