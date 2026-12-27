import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import en from '../src/i18n/en.json' with { type: 'json' }
import { lineEnds } from './line-ends.ts'
import { expect, test, type Page } from './test.ts'

// 「再練一組」 under the lists of reading texts and recordings: texts beside those of the study path, the ones never met
// first. They are no steps: nothing is marked as finished. (And the texts only mock exams show fit a phone, too.)

interface Text { id: string; questions?: unknown[]; blanks?: unknown[] }
interface Texts { passages: Text[]; cloze: Text[]; items: Text[] }
const data = async <T>(f: string) => JSON.parse(await readFile(`src/data/${f}`, 'utf8')) as T

const start = (page: Page, lang = 'en') =>
  page.addInitScript((lang) => {
    Object.defineProperty(speechSynthesis, 'speak', { value: () => {} })
    if (localStorage.getItem('jlpt.settings.v1')) return
    localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang, reader: lang === 'en' ? 'other' : 'chinese', unlockAll: true }, version: 1 }))
  }, lang)
const met = (page: Page): Promise<string[]> => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('jlpt.asked.v1') ?? '{"state":{}}').state.texts ?? {}))
const done = (page: Page): Promise<string[]> => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('jlpt.progress.v1') ?? '{"state":{}}').state.done ?? {}))

/** Takes the first option of every question of the text that is open. */
async function answerText(page: Page) {
  for (const s of await page.getByTestId('reading-page').locator('section').all()) await s.getByRole('radio').or(s.locator('button[data-testid^="option"]')).first().click()
  await page.getByTestId('reading-check').click()
  await expect(page.getByTestId('reading-score')).toBeVisible()
}

test('a set of short texts: two new ones, a score, the next set brings others, and nothing counts as a finished step', async ({ page }) => {
  await start(page)
  await page.goto('./#/level/N5/reading/short')
  await page.getByTestId('more-set').click()
  await expect(page.getByTestId('set-at')).toContainText('1 / 2')
  await answerText(page)
  await expect(page.getByTestId('set-score')).toHaveCount(0)
  await page.getByTestId('more-next').click()
  await expect(page.getByTestId('set-at')).toContainText('2 / 2')
  // After a reload the learner is where they were.
  const second = await page.getByTestId('passage').textContent()
  await page.reload()
  await expect(page.getByTestId('set-at')).toContainText('2 / 2')
  expect(await page.getByTestId('passage').textContent()).toBe(second)
  await answerText(page)
  await expect(page.getByTestId('set-score')).toContainText('of 2')
  const first = await met(page)
  expect(first).toHaveLength(2)
  for (const id of first) expect(id).toMatch(/^n5-rd-1\d\d$/)
  await page.getByTestId('more-again').click()
  await expect(page.getByTestId('set-at')).toContainText('1 / 2')
  await answerText(page)
  await page.getByTestId('more-next').click()
  await expect.poll(async () => (await met(page)).length).toBe(4)
  expect(await done(page)).toEqual([])
})

test('a set of quick replies: five recordings one after another', async ({ page }) => {
  await start(page, 'zh-Hant')
  await page.goto('./#/level/N4/listening/quick')
  await page.getByTestId('more-set').click()
  for (let i = 1; i <= 5; i++) {
    await expect(page.getByTestId('set-at')).toContainText(`${i} / 5`)
    await page.keyboard.press('1')
    await expect(page.getByTestId('feedback')).toBeVisible()
    if (i < 5) await page.getByTestId('more-next').click()
  }
  await expect(page.getByTestId('set-score')).toContainText('/ 5')
  expect(await met(page)).toHaveLength(5)
  expect(await done(page)).toEqual([])
})

test('N3 has more of its longer kinds, too: a long text and a recording to sum up', async ({ page }) => {
  await start(page)
  for (const [route, id] of [['reading/long', /^n3-rd-1\d\d$/], ['listening/summary', /^n3-ls-1\d\d$/]] as const) {
    await page.goto(`./#/level/N3/${route}`)
    const before = await met(page)
    await page.getByTestId('more-set').click()
    await expect(page.getByTestId(route.startsWith('reading') ? 'reading-page' : 'listening-page')).toBeVisible()
    await expect.poll(async () => (await met(page)).filter((x) => !before.includes(x)).length).toBe(1)
    expect((await met(page)).find((x) => !before.includes(x))).toMatch(id)
  }
  expect(await done(page)).toEqual([])
})

test('the page of a text knows no text of an exam or of the extra practice', async ({ page }) => {
  await start(page)
  for (const route of ['reading/n5-xr-001', 'reading/n5-rd-101', 'listening/n5-xl-001', 'listening/n5-ls-101', 'reading/n5-xc-001', 'level/N5/reading/long/more', 'reading/n3-rd-101', 'listening/n3-xl-001', 'reading/n1-xr-001', 'level/N2/reading/short/more']) {
    await page.goto(`./#/${route}`)
    await expect(page.getByRole('heading', { name: en['common.notFound'] }), route).toBeVisible()
  }
})

for (const level of ['n5', 'n4', 'n3', 'n2', 'n1']) {
  if (!existsSync(`src/data/mock/${level}.json`)) continue
  for (const skill of ['reading', 'listening'] as const)
    test(`${level}: every new text (${skill}) fits a phone, and no line ends inside a word`, async ({ page }) => {
      test.setTimeout(150_000)
      const exams = await data<{ sets: Texts[] }>(`mock/${level}.json`)
      const more = existsSync(`src/data/more/${level}.json`) ? [await data<Texts>(`more/${level}.json`)] : []
      // The file of the study path's texts is answered with the new ones, so that each has a page of its own.
      const all = (of: (s: Texts) => Text[], code: string) => [...exams.sets, ...more].flatMap(of).map((x, i) => ({ ...x, id: `${level}-${code}-${String(i + 1).padStart(3, '0')}` }))
      const [passages, cloze, items] = [all((s) => s.passages, 'rd'), all((s) => s.cloze, 'cz'), all((s) => s.items, 'ls')]
      const body = { level: level.toUpperCase(), ...(skill === 'reading' ? { passages, cloze } : { items }) }
      await page.route(`**/assets/${level}/${skill}-*.js`, (r) => r.fulfill({ contentType: 'text/javascript', body: `export default ${JSON.stringify(body)}` }))
      await page.setViewportSize({ width: 360, height: 740 })
      await start(page, 'zh-Hant')
      const wide = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      const bad: string[] = []
      for (const [i, x] of (skill === 'reading' ? [...passages, ...cloze] : items).entries()) {
        await page.goto(`./#/${skill}/${x.id}`)
        await expect(page.getByTestId(`${skill}-page`)).toBeVisible()
        if (!i) await page.evaluate(() => document.fonts.ready)
        const look = async (when: string) => {
          const wrong = (await lineEnds(page)).wrong
          if ((await wide()) > 0 || wrong.length) bad.push(`${x.id} ${when}: ${await wide()} px ${JSON.stringify(wrong)}`)
        }
        await look('open')
        if (skill === 'reading') await answerText(page)
        else {
          await page.keyboard.press('1')
          await expect(page.getByTestId('feedback')).toBeVisible()
        }
        await look('answered')
      }
      expect(bad).toEqual([])
    })
}
