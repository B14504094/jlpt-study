import AxeBuilder from '@axe-core/playwright'
import { chromium, webkit, type Browser } from '@playwright/test'
import { existsSync, readdirSync } from 'node:fs'
import { expect, test, type Page } from './test.ts'
import en from '../src/i18n/en.json' with { type: 'json' }
import zh from '../src/i18n/zh-Hant.json' with { type: 'json' }
import type { Level } from '../src/data/schema.ts'
import type { Reader } from '../src/lib/readerPath.ts'
import type { ProgressState } from '../src/store/progress.ts'
import { mulberry32, plus, savedOn, stepKeys, study, withoutDays, withResults } from '../tests/learners.ts'

// The line on Home (when the level is finished, when the next JLPT is) and the page behind it, #/progress.
// tests/estimate.test.ts and tests/exams.test.ts check what is worked out; here it is what the learner sees and saves.

const PROGRESS = 'jlpt.progress.v1'
const SETTINGS = 'jlpt.settings.v1'
const TODAY = '2026-12-26'
/** Noon in Taipei and Hong Kong. */
const noon = (day: string) => new Date(`${day}T12:00:00+08:00`)
const plain = (s: string) => s.replace(/[\u00a0\u2060]/g, (c) => (c === '\u00a0' ? ' ' : ''))

/** A learner who studied nearly every day for `days` days until today, with the cards and results of it. */
function learner(levels: Level[], reader: Reader, days: number, seed = 1, today = TODAY): ProgressState {
  const steps = levels.reduce((n, l) => n + stepKeys(l, reader).length, 0)
  const life = study(mulberry32(seed), { week: Array<number>(7).fill(0.8), steps: 1.6, uneven: 0.3, mood: 0.1, pause: 0, pauseDays: [3, 5] }, steps, plus(today, -days))
  return withResults(savedOn(today, reader, levels, life), reader)
}
const MID = learner(['N5', 'N4'], 'chinese', 40)

interface Start {
  progress?: Partial<ProgressState>
  settings?: object
  day?: string
}
async function start(page: Page, { progress, settings = {}, day = TODAY }: Start = {}) {
  await page.clock.setFixedTime(noon(day))
  await page.addInitScript(
    ({ progress, settings, keys }) => {
      if (!location.protocol.startsWith('http') || localStorage.getItem(keys[0])) return
      localStorage.setItem(keys[0], JSON.stringify({ state: { lang: 'zh-Hant', reader: 'chinese', ...settings }, version: 1 }))
      if (progress) localStorage.setItem(keys[1], JSON.stringify({ state: progress, version: 6 }))
    },
    { progress, settings, keys: [SETTINGS, PROGRESS] },
  )
}
const saved = (page: Page): Promise<ProgressState> => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{"state":{}}').state, PROGRESS)
const line = (page: Page) => page.getByTestId('estimate-line')
/** What it says, once the steps are counted: until then the texts of the page are hidden. */
const text = async (page: Page, id: string) => {
  await expect(page.getByTestId(id)).toBeVisible()
  await expect(page.locator('.progress-page[data-loading]')).toHaveCount(0)
  return plain((await page.getByTestId(id).innerText()).replace(/\s*\n\s*/g, ' '))
}

test.use({ timezoneId: 'Asia/Taipei' })

test.describe('the line on Home', () => {
  test('says when the level is finished and when the exam is, and opens the page', async ({ page }) => {
    await start(page, { progress: MID })
    await page.goto('./#/')
    await expect(line(page)).toBeVisible()
    expect(await text(page, 'estimate-line')).toMatch(/^N5 約 2027 年 \d(–\d)? 月學完 ‧ 下次 JLPT：2027 年 7 月 4 日$/)
    expect((await line(page).boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await line(page).click()
    await expect(page.locator('main h1')).toHaveText('學習進度')
    await expect(page.getByTestId('row-N5')).toHaveAttribute('data-state', 'now')
  })

  test('is quiet about what it does not know yet: a first visit, a pause, the end', async ({ page }) => {
    await start(page)
    await page.goto('./#/')
    await expect(line(page)).toBeVisible()
    expect(await text(page, 'estimate-line')).toBe('下次 JLPT：2027 年 7 月 4 日')
    // A first visit leaves nothing in the saved progress.
    expect((await saved(page)).stepDays).toBeUndefined()
    const { stepDays, days, ...rest } = MID
    const put = (state: object) => page.evaluate(([k, s]) => localStorage.setItem(k, s), [PROGRESS, JSON.stringify({ state, version: 6 })])
    await put({ ...rest, days: Object.fromEntries(Object.keys(days).map((d) => [plus(d, -60), 9])), stepDays: Object.fromEntries(Object.entries(stepDays!).map(([k, d]) => [k, plus(d, -60)])) })
    await page.reload()
    await expect(line(page)).toBeVisible()
    expect(await text(page, 'estimate-line')).toBe('下次 JLPT：2027 年 7 月 4 日')
    // The page behind the line says why.
    await line(page).click()
    await expect(page.locator('main')).toContainText('完成下一步後會重新估算')
    await page.goto('./#/')
    await put({ ...rest, days, last: 'N1', checkpoints: Object.fromEntries(['N5', 'N4', 'N3', 'N2', 'N1'].map((l) => [l, { best: 90, passed: true, attempts: 1, at: noon(TODAY).getTime() }])) })
    await page.reload()
    await expect(line(page)).toBeVisible()
    expect(await text(page, 'estimate-line')).toBe('下次 JLPT：2027 年 7 月 4 日')
  })

  test('one switch in the settings hides it, and it stays hidden', async ({ page }) => {
    await start(page, { progress: MID })
    await page.goto('./#/settings')
    const toggle = page.getByRole('switch', { name: zh['settings.estimate'] })
    await expect(toggle).toBeChecked()
    await toggle.click()
    await page.goto('./#/')
    await expect(page.getByTestId('stat-words')).toBeVisible()
    await expect(line(page)).toHaveCount(0)
    await page.reload()
    await expect(page.getByTestId('stat-words')).toBeVisible()
    await expect(line(page)).toHaveCount(0)
    await page.goto('./#/progress')
    await expect(page.getByTestId('next-exam')).toBeVisible()
  })

  test('Home asks for no more files because of it', async ({ browser }) => {
    const files = async (estimate: boolean) => {
      const page = await browser.newPage({ serviceWorkers: 'block', timezoneId: 'Asia/Taipei' })
      const asked: string[] = []
      page.on('request', (r) => asked.push(new URL(r.url()).pathname))
      await start(page, { progress: MID, settings: { estimate } })
      await page.goto('./#/')
      await expect(page.getByTestId('stat-words')).toBeVisible()
      await page.waitForLoadState('networkidle')
      await page.close()
      return asked.sort()
    }
    expect(await files(true)).toEqual(await files(false))
  })
})

test.describe('the days of finished steps', () => {
  test('a step finished now gets the day of today, on whichever page it was, and once', async ({ page }) => {
    await start(page, { progress: { ...MID, stepDays: undefined, days: { [plus(TODAY, -1)]: 5, [TODAY]: 5 } } })
    await page.goto('./#/')
    await expect(page.getByTestId('next-step')).toBeVisible()
    await expect.poll(async () => (await saved(page)).stepDays?.N5).toBe(TODAY)
    const before = (await saved(page)).stepDays!
    // It was there before days were kept: the lessons have no day, the rest that of their result.
    expect(before['N5:vocab:1']).toBe('')
    expect(before['N5:kana']).toBe(MID.stepDays!['N5:kana'])
    expect(before['N5:mock']).toBeUndefined()
    // (The guide to the test of N5 is finished by reading it.)
    await page.evaluate((k) => {
      const s = JSON.parse(localStorage.getItem(k)!)
      delete s.state.done['guide:N5']
      delete s.state.stepDays['N5:guide']
      localStorage.setItem(k, JSON.stringify(s))
    }, PROGRESS)
    await page.reload()
    await expect(page.getByTestId('next-step')).toBeVisible()
    await page.evaluate(() => (location.hash = '#/guide/N5'))
    await expect(page.locator('main h1')).toBeVisible()
    await expect.poll(async () => (await saved(page)).stepDays!['N5:guide']).toBe(TODAY)
  })

  test('a step noticed days later has the last day of study, not today', async ({ page }) => {
    const { 'N5:vocab:1': first, ...stepDays } = MID.stepDays!
    await start(page, { progress: { ...MID, stepDays }, day: plus(TODAY, 5) })
    await page.goto('./#/')
    await expect.poll(async () => (await saved(page)).stepDays!['N5:vocab:1']).toBe(first)
  })

  test('two tabs: what one learns is not lost when the other keeps a day', async ({ page }) => {
    await start(page, { progress: MID })
    await page.goto('./#/')
    await expect(line(page)).toBeVisible()
    const other = await page.context().newPage()
    await other.clock.setFixedTime(noon(TODAY))
    await other.goto('./#/')
    await expect(line(other)).toBeVisible()
    // The other tab saves a day of study, a card and the end of a step; this one finishes another step right after it.
    await other.evaluate((k) => {
      const s = JSON.parse(localStorage.getItem(k)!)
      s.state.cards['n4-v-0001'] = { ef: 2.5, iv: 1, reps: 1, due: 20900, lapses: 0 }
      s.state.stepDays['N4:guide'] = '2026-12-26'
      s.state.days['2026-12-26'] = 77
      delete s.state.done['guide:N5']
      delete s.state.stepDays['N5:guide']
      localStorage.setItem(k, JSON.stringify(s))
    }, PROGRESS)
    await page.evaluate(() => (location.hash = '#/guide/N5'))
    await expect.poll(async () => (await saved(page)).stepDays!['N5:guide']).toBe(TODAY)
    await page.waitForTimeout(1000)
    for (const p of [page, other]) {
      const s = await saved(p)
      expect(s.cards['n4-v-0001']).toBeTruthy()
      expect(s.stepDays).toMatchObject({ 'N4:guide': TODAY, 'N5:guide': TODAY, 'N5:vocab:1': MID.stepDays!['N5:vocab:1'] })
      expect(s.days[TODAY]).toBe(77)
      expect(Object.keys(s.cards).length).toBe(Object.keys(MID.cards).length + 1)
    }
    await other.close()
  })

  test('an old save and an old export file load, and nothing is lost', async ({ page }) => {
    const { stepDays: _, ...old } = learner(['N5'], 'other', 30, 3)
    await start(page, { progress: old, settings: { reader: 'other' } })
    await page.goto('./#/')
    await expect(line(page)).toContainText('N5 約')
    expect(await saved(page)).toMatchObject(JSON.parse(JSON.stringify(old)))
    // The file of a version that did not know the days.
    const { stepDays: __, ...n4 } = learner(['N4'], 'chinese', 25, 4)
    await page.goto('./#/settings')
    page.once('dialog', (d) => void d.accept())
    await page.getByTestId('import-input').setInputFiles({
      name: 'old.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ app: 'jlpt-study', version: 6, exportedAt: '2026-12-01T00:00:00Z', settings: { reader: 'chinese' }, progress: { ...n4, last: 'N4' } })),
    })
    await expect(page.getByRole('status').filter({ hasText: zh['settings.import.ok'] })).toBeVisible()
    const now = await saved(page)
    expect(now).toMatchObject(JSON.parse(JSON.stringify(n4)))
    expect(Object.keys(now.stepDays ?? {}).filter((k) => k.startsWith('N5'))).toEqual([])
    await page.goto('./#/')
    await expect(line(page)).toContainText('N4 約')
  })
})

test.describe('the page', () => {
  test('three short parts: the exam, the five levels, my speed', async ({ page }) => {
    await start(page, { progress: learner(['N5', 'N4'], 'chinese', 120, 3) })
    await page.goto('./#/progress')
    await expect(page.locator('main h2')).toHaveText([zh['progress.exam'], zh['progress.levels'], zh['progress.speed']])
    // Finished, now, later.
    await expect(page.getByTestId('row-N5')).toHaveAttribute('data-state', 'passed')
    expect(await text(page, 'row-N5')).toMatch(/^N5 學完了，花了約 \d 個月$/)
    expect(await text(page, 'row-N4')).toMatch(/^N4 約 2027 年 .*月學完 \d+ \/ 108 步$/)
    for (const l of ['N3', 'N2', 'N1']) expect(await text(page, `row-${l}`)).toMatch(new RegExp(`^${l} 約 .*學完$`))
    expect(await text(page, 'exam-plan')).toBe('考試前應該可以學完 N4。')
    expect(await text(page, 'speed')).toMatch(/每週約 \d+ 步 最近 28 天，休息的日子也算在內 2026 年 \d+ 月 \d+ 日開始，已學完 \d+ 步。$/)
    // Finishing the path is not passing the exam, and the page never says so.
    expect(await text(page, 'levels')).toContain('學完路線不等於一定合格，可以先做模擬考。')
    expect((await page.locator('main').innerText()).replace('不等於一定合格', '')).not.toMatch(/合格|達到|落後/)
    await page.getByTestId('mock-link').click()
    await expect(page).toHaveURL(/#\/mock\/N4$/)
  })

  test('the city: Taipei first, Hong Kong by its time zone, and the choice is remembered', async ({ page, browser }) => {
    await start(page)
    await page.goto('./#/progress')
    await expect(page.getByRole('radio', { name: '台北' })).toBeChecked()
    expect(await text(page, 'exam-date')).toBe('2027 年 7 月 4 日')
    // The date of Taipei is published, that of Hong Kong is not.
    await expect(page.getByTestId('organiser')).toHaveAttribute('href', 'https://www.jlpt.tw/')
    await page.getByRole('radio', { name: '香港' }).click()
    expect(await text(page, 'exam-date')).toBe('預計 2027 年 7 月 4 日')
    await expect(page.getByTestId('organiser')).toHaveAttribute('href', 'https://www.japanese-edu.org.hk/')
    expect(await text(page, 'next-exam')).toContain('報名通常在 3–4 月（7 月場）、8–9 月（12 月場），以官網為準。')
    await page.reload()
    await expect(page.getByRole('radio', { name: '香港' })).toBeChecked()

    const there = await browser.newPage({ serviceWorkers: 'block', timezoneId: 'Asia/Hong_Kong' })
    const asked: string[] = []
    await there.exposeFunction('asked', (x: string) => void asked.push(x))
    await there.addInitScript(() => {
      navigator.geolocation.getCurrentPosition = () => void (window as unknown as { asked: (x: string) => void }).asked('location')
    })
    await start(there)
    await there.goto('./#/progress')
    await expect(there.getByRole('radio', { name: '香港' })).toBeChecked()
    expect(asked).toEqual([])
    await there.close()
  })

  test('the switch stays where it was pressed, on a phone too', async ({ browser }) => {
    for (const lang of ['zh-Hant', 'en'])
      for (const day of [TODAY, '2027-08-01', '2027-06-01'])
        for (const width of [360, 1452]) {
          const page = await browser.newPage({ serviceWorkers: 'block', timezoneId: 'Asia/Taipei', viewport: { width, height: 800 } })
          await start(page, { settings: { lang }, day })
          await page.goto('./#/progress')
          await expect(page.locator('.progress-page[data-loading]')).toHaveCount(0)
          await page.evaluate(() => document.fonts.ready)
          const place = async () => {
            const box = (await page.getByRole('radio').nth(1).boundingBox())!
            return [Math.round(box.x), Math.round(box.y)]
          }
          const before = await place()
          await page.getByRole('radio').nth(1).click()
          await expect(page.getByRole('radio').nth(1)).toBeChecked()
          const after = await place()
          // (The name of the city chosen is bold: a pixel or two.)
          expect(Math.abs(after[0] - before[0]), `${lang}, ${day}, ${width}`).toBeLessThanOrEqual(4)
          expect(after[1], `${lang}, ${day}, ${width}`).toBe(before[1])
          await page.close()
        }
  })

  test('only the date, on the exam day too and wherever the device is; the day after, the next exam', async ({ browser }) => {
    for (const [moment, zone, date] of [
      ['2027-07-03T12:00:00+08:00', 'Asia/Taipei', '2027 年 7 月 4 日'],
      ['2027-07-04T09:00:00+08:00', 'Asia/Taipei', '2027 年 7 月 4 日'],
      // Still 3 July in New York, already 4 July in Auckland.
      ['2027-07-04T09:00:00+08:00', 'America/New_York', '2027 年 7 月 4 日'],
      ['2027-07-03T23:00:00+08:00', 'Pacific/Auckland', '2027 年 7 月 4 日'],
      ['2027-07-05T00:30:00+08:00', 'America/New_York', '預計 2027 年 12 月 5 日'],
      ['2027-12-05T09:00:00+08:00', 'Asia/Taipei', '預計 2027 年 12 月 5 日'],
      ['2027-12-06T09:00:00+08:00', 'Asia/Taipei', '預計 2028 年 7 月 2 日'],
    ]) {
      const page = await browser.newPage({ serviceWorkers: 'block', timezoneId: zone })
      await start(page)
      await page.clock.setFixedTime(new Date(moment))
      await page.goto('./#/progress')
      expect(await text(page, 'exam-date'), moment).toBe(date)
      // Never how many days are left.
      expect(await text(page, 'next-exam'), moment).not.toMatch(/還有|今天|\d 天/)
      await page.goto('./#/')
      await expect(line(page)).toBeVisible()
      expect(await text(page, 'estimate-line'), moment).toBe(`下次 JLPT：${date}`)
      await page.close()
    }
  })

  test('half of N5 after three weeks: N4 for sure, N3 with some luck, and nothing about N2', async ({ page }) => {
    const days = Array.from({ length: 21 }, (_, i) => plus(TODAY, i - 20))
    const life = { days, finished: Array.from({ length: 57 }, (_, i) => days[Math.floor((i * 21) / 57)]) }
    const { stepDays: _, ...old } = withResults(withoutDays(savedOn(TODAY, 'chinese', ['N5'], life), TODAY), 'chinese')
    // The lessons too: their cards are there, only the days are not.
    const { cards } = withResults(savedOn(TODAY, 'chinese', ['N5'], life), 'chinese')
    await start(page, { progress: { ...old, cards } })
    await page.goto('./#/progress')
    expect(await text(page, 'row-N5')).toMatch(/ 57 \/ 117 步$/)
    expect(await text(page, 'row-N3')).toBe('N3 約 2027 年 4–7 月學完')
    expect(await text(page, 'exam-plan')).toBe('考試前應該可以學完 N4，順利的話還有 N3。')
    expect(await text(page, 'next-exam')).not.toMatch(/N2|%|每週/)
    await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ state: { ...JSON.parse(localStorage.getItem(k)!).state, lang: 'en' }, version: 1 })), SETTINGS)
    await page.reload()
    expect(await text(page, 'exam-plan')).toBe('You should finish N4 before the exam, and N3 too if all goes well.')
  })
})

test.describe('layout', () => {
  const SIZES = [
    [360, 640],
    [820, 1100],
    [1452, 900],
  ] as const
  const people: [string, ProgressState, Reader][] = [
    ['in N5', MID, 'chinese'],
    ['in N4', learner(['N5', 'N4'], 'other', 120, 3), 'other'],
  ]
  /** Words or months that end on another line than they begin, and what is past the edge. */
  const problems = (page: Page) =>
    page.evaluate(() => {
      const out = document.documentElement.scrollWidth > document.documentElement.clientWidth ? ['the page scrolls sideways'] : []
      const range = document.createRange()
      for (const el of document.querySelectorAll('.progress-page, .home-when')) {
        const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
        for (let n = walk.nextNode(); n; n = walk.nextNode()) {
          const t = n as Text
          // A Latin word, a number, or a number with what it counts.
          for (const m of t.data.matchAll(/[\d–]+\u00a0[^\s，。（）、–]|[A-Za-z0-9%]+/g)) {
            range.setStart(t, m.index)
            range.setEnd(t, m.index + m[0].length)
            const tops = [...range.getClientRects()].filter((r) => r.width).map((r) => r.top)
            if (Math.max(...tops) - Math.min(...tops) > 8) out.push(m[0])
          }
        }
      }
      // The date of the exam is on one line; on Home a line may end after the ‧, not in the date.
      for (const el of document.querySelectorAll('.home-when > span:last-child, .exam-date')) {
        range.selectNodeContents(el)
        const tops = [...range.getClientRects()].filter((r) => r.width).map((r) => r.top)
        if (Math.max(...tops) - Math.min(...tops) > 8) out.push(el.textContent)
      }
      return out
    })
  /** The older Chrome beside the new one, and Safari's engine. */
  const older = () => {
    const dir = `${process.env.LOCALAPPDATA ?? ''}/ms-playwright`
    const found = existsSync(dir) ? readdirSync(dir).filter((d) => /^chromium-\d+$/.test(d)).sort() : []
    const path = found[0] && `${dir}/${found[0]}/chrome-win64/chrome.exe`
    return path && existsSync(path) ? path : undefined
  }
  const check = async (browser: Browser, baseURL: string, themes: string[]) => {
    for (const [who, progress, reader] of people)
      for (const lang of ['zh-Hant', 'en'])
        for (const theme of themes) {
          const page = await browser.newPage({ serviceWorkers: 'block', baseURL, locale: 'zh-TW', timezoneId: 'Asia/Hong_Kong' })
          await start(page, { progress, settings: { lang, theme, reader } })
          for (const [width, height] of SIZES) {
            const name = `${who}, ${lang}, ${theme}, ${width}`
            await page.setViewportSize({ width, height })
            for (const route of ['progress', '']) {
              await page.goto(`./#/${route}`)
              await expect(route ? page.getByTestId('row-N1') : line(page)).toContainText(route ? 'N1' : 'JLPT')
              await expect(page.locator('.progress-page[data-loading]')).toHaveCount(0)
              await page.evaluate(() => document.fonts.ready)
              expect.soft(await problems(page), `${name} ${route}`).toEqual([])
            }
            expect.soft(await page.evaluate(() => document.documentElement.classList.contains('dark')), name).toBe(theme === 'dark')
          }
          // The check sees a cut word where there is one.
          await page.addStyleTag({ content: '.home-when * { width: 1.5rem; white-space: normal; word-break: break-all }' })
          expect(await problems(page), `${who}, ${lang}`).not.toEqual([])
          await page.close()
        }
  }
  test('fits a phone, a tablet and a computer, light and dark, in both languages', async ({ browser, baseURL }) => {
    test.setTimeout(150_000)
    await check(browser, baseURL!, ['light', 'dark'])
  })
  test('can be read and used by everyone, light and dark', async ({ page }) => {
    await start(page, { progress: MID })
    for (const theme of ['light', 'dark'] as const) {
      await page.goto('./#/progress')
      await page.evaluate(([k, theme]) => localStorage.setItem(k, JSON.stringify({ state: { ...JSON.parse(localStorage.getItem(k)!).state, theme }, version: 1 })), [SETTINGS, theme])
      await page.reload()
      await expect(page.getByTestId('row-N1')).toContainText('學完')
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`), theme).toEqual([])
      for (const el of await page.locator('.progress-page :is(a, [role=radio])').all()) {
        const box = (await el.boundingBox())!
        expect(Math.min(box.width, box.height), `${await el.innerText()}, ${theme}`).toBeGreaterThanOrEqual(44)
      }
      await expect(page.locator('.progress-page').locator('svg.text-bad, .bg-bad-wash, .text-bad')).toHaveCount(0)
    }
  })
  test('the same in Safari and in an older Chrome', async ({ baseURL }) => {
    test.setTimeout(150_000)
    const old = older()
    for (const make of [() => webkit.launch(), ...(old ? [() => chromium.launch({ executablePath: old })] : [])]) {
      const browser = await make()
      await check(browser, baseURL!, ['light'])
      await browser.close()
    }
  })

  test('nothing on Home moves while it loads, however slow the files are', async ({ browser }) => {
    for (const [width, height] of SIZES)
      for (const progress of [undefined, MID]) {
        const page = await browser.newPage({ serviceWorkers: 'block', timezoneId: 'Asia/Taipei', viewport: { width, height } })
        await start(page, { progress })
        await page.addInitScript(() => {
          const w = window as unknown as { moved: string[] }
          w.moved = []
          new PerformanceObserver((list) => {
            for (const e of list.getEntries() as (PerformanceEntry & { value: number })[]) w.moved.push(e.value.toFixed(4))
          }).observe({ type: 'layout-shift', buffered: true })
        })
        // The files of the level are half a second late.
        await page.route(/\/assets\/.*(outline|path)/, async (route) => {
          await new Promise((ok) => setTimeout(ok, 500))
          await route.continue()
        })
        await page.goto('./#/')
        const shown = () =>
          page.evaluate(() =>
            Object.fromEntries(
              ['.home-due', '.home-levels', '.home-stats', '.home-when']
                .map((s) => document.querySelector(s))
                .filter((el) => el && getComputedStyle(el).visibility === 'visible')
                .map((el) => [el!.className, Math.round(el!.getBoundingClientRect().top + scrollY)]),
            ),
          )
        const seen: Record<string, number>[] = []
        for (let i = 0; i < 60 && !(await page.getByTestId('next-step').isVisible()); i++) seen.push(await shown())
        await expect(line(page)).toBeVisible()
        await page.waitForLoadState('networkidle')
        const end = await shown()
        for (const s of seen) expect(end).toMatchObject(s)
        expect(await page.evaluate(() => (window as unknown as { moved: string[] }).moved), `${width}`).toEqual([])
        await page.close()
      }
  })
  test('a very slow connection does not hold back what is there already', async ({ page }) => {
    await start(page, { progress: MID })
    await page.route(/\/assets\/.*(outline|path)/, async (route) => {
      await new Promise((ok) => setTimeout(ok, 6000))
      await route.continue()
    })
    await page.goto('./#/')
    await expect(page.getByTestId('home-review')).toBeVisible({ timeout: 5000 })
    await expect(page.getByTestId('next-step')).toHaveCount(0)
    // The line says it from the saved days alone.
    await expect(line(page)).toContainText('N5 約 2027')
  })
})

test('both languages have the same texts for it', () => {
  const keys = (t: object) => Object.keys(t).filter((k) => k.startsWith('progress.') || k.startsWith('settings.estimate'))
  expect(keys(en)).toEqual(keys(zh))
})
