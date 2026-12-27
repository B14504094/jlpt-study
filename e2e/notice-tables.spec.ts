import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import zh from '../src/i18n/zh-Hant.json' with { type: 'json' }
import { lineEnds } from './line-ends.ts'
import { expect, test, type Page } from './test.ts'

// The table of a notice (timetable, price list) on a small phone: its cells wrap, it fits when it can, and one that has
// to slide fades out at the side where there is more of it, like the tables of the topics.
test.use({ viewport: { width: 360, height: 740 } })

type Passage = { id: string; notice?: { table?: object } }
const data = async <T>(f: string) => (existsSync(`src/data/${f}`) ? (JSON.parse(await readFile(`src/data/${f}`, 'utf8')) as T) : undefined)
const start = (page: Page) =>
  page.addInitScript(() => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader: 'chinese', unlockAll: true }, version: 1 }))
  })
const box = (page: Page) => page.getByTestId('notice').locator('.side-scroll')
const faded = (page: Page) => box(page).evaluate((el) => ['::before', '::after'].map((side) => getComputedStyle(el, side).opacity).join(' '))
const slideTo = (page: Page, left: number) => box(page).locator('> div').evaluate((el, left) => el.scrollTo({ left, behavior: 'instant' }), left)
/** The width that does not fit, the smallest text, and readings that the box cuts off at the left. */
const look = (page: Page) =>
  box(page).evaluate((el) => {
    const scroll = el.firstElementChild!
    const left = scroll.getBoundingClientRect().left
    return {
      over: scroll.scrollWidth - scroll.clientWidth,
      text: Math.min(...[...el.querySelectorAll('td [lang=ja], th [lang=ja]')].map((c) => parseFloat(getComputedStyle(c).fontSize))),
      cut: [...el.querySelectorAll('rt')].filter((r) => r.getBoundingClientRect().left < left - 0.5).map((r) => r.textContent),
      page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }
  })

/** The tables that fit at 360 px. (Another one that does: add it. One that no longer does: its cells grew.) */
const FITS = ['n5-rd-009', 'n5-rd-108', 'n5-xr-004', 'n4-rd-009', 'n4-rd-110', 'n4-xr-005', 'n4-xr-010', 'n3-rd-107', 'n2-xr-011']

for (const level of ['n5', 'n4', 'n3', 'n2', 'n1'])
  test(`${level}: a table fits, or slides and fades until its end`, async ({ page }) => {
    const [path, more, mock] = [await data<{ passages: Passage[] }>(`reading/${level}.json`), await data<{ passages: Passage[] }>(`more/${level}.json`), await data<{ sets: { passages: Passage[] }[] }>(`mock/${level}.json`)]
    const all = [path, more, ...(mock?.sets ?? [])].flatMap((s) => s?.passages ?? []).filter((p) => p.notice?.table)
    expect(all.length).toBeGreaterThan(1)
    // The file of the study path's texts is answered with these, so that each has a page of its own.
    const passages = all.map((p, i) => ({ ...p, id: `${level}-rd-${String(i + 1).padStart(3, '0')}` }))
    await page.route(`**/assets/${level}/reading-*.js`, (r) => r.fulfill({ contentType: 'text/javascript', body: `export default ${JSON.stringify({ level: level.toUpperCase(), passages, cloze: [] })}` }))
    await start(page)
    const fits: string[] = []
    for (const [i, { id }] of passages.entries()) {
      const name = all[i].id
      await page.goto(`./#/reading/${id}`)
      await expect(page.getByTestId('notice')).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      expect((await lineEnds(page)).wrong, name).toEqual([])
      const { over, ...rest } = await look(page)
      expect(rest, name).toEqual({ text: 18, cut: [], page: 0 })
      if (over <= 1) {
        fits.push(name)
        await expect.poll(() => faded(page), name).toBe('0 0')
        continue
      }
      await expect.poll(() => faded(page), name).toBe('0 1')
      await slideTo(page, over)
      await expect.poll(() => faded(page), `${name}, at its end`).toBe('1 0')
      await slideTo(page, 0)
      await expect.poll(() => faded(page), `${name}, back`).toBe('0 1')
    }
    expect(fits.sort()).toEqual(FITS.filter((x) => x.startsWith(level)).sort())
  })

test('a computer has room for the whole table: no fade', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await start(page)
  await page.goto('./#/reading/n5-rd-008')
  await expect(page.getByTestId('notice')).toBeVisible()
  await expect.poll(() => faded(page)).toBe('0 0')
})

test('the notice of a mock exam has the same table', async ({ page }) => {
  page.on('dialog', (d) => d.accept())
  await start(page)
  await page.goto('./#/mock/N4')
  await page.getByTestId('mock-start').click()
  await expect(page.getByTestId('test')).toBeVisible()
  // The first section (words and kanji) ends without an answer.
  await page.getByTestId('test-list').click()
  await page.getByTestId('test').getByLabel(zh['checkpoint.sections']).locator('button').last().click()
  await page.getByTestId('finish').click()
  await page.getByTestId('mock-continue').click()
  const next = page.getByTestId('test-next')
  for (let i = 0; i < 60 && !(await page.getByTestId('notice').count()); i++) await next.click()
  await expect(box(page).locator('table')).toBeVisible()
  const { over, text, page: wide } = await look(page)
  expect({ text, wide }).toEqual({ text: 18, wide: 0 })
  await expect.poll(() => faded(page)).toBe(over > 1 ? '0 1' : '0 0')
})
