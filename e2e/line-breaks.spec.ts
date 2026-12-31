import { existsSync, readdirSync } from 'node:fs'
import { chromium, webkit, type Browser } from '@playwright/test'
import { cutReadings, lineEnds, looseReadings, markStarts, openFresh } from './line-ends.ts'
import { expect, test, type Page } from './test.ts'

// A line of Japanese ends only where lib/squares.ts allows it (<wbr>) or after a mark such as 「、」, also inside a
// highlighted word and in a sentence quoted in an explanation. (tests/line-breaks.test.ts checks the places themselves.)
// Safari and Firefox break lines in their own way: E2E_BROWSERS=all. The pages of the five levels are read in Chrome, in
// Safari's engine and in an older Chrome here in every run: before version 159 it broke a line before every reading.

test.use({ viewport: { width: 360, height: 740 } })

const start = (page: Page, lang = 'zh-Hant') =>
  page.addInitScript((lang) => {
    if (!location.protocol.startsWith('http') || localStorage.getItem('jlpt.settings.v1')) return
    localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang, reader: lang === 'en' ? 'other' : 'chinese', unlockAll: true }, version: 1 }))
  }, lang)

/** What goes past the edge of the phone, apart from what scrolls by itself. */
const cutOff = (page: Page) =>
  page.evaluate(() => {
    const width = document.documentElement.clientWidth
    const out = document.documentElement.scrollWidth > width ? ['the page scrolls sideways'] : []
    for (const el of document.querySelectorAll('main .phrased, main .sheet, main .slot, main .blank-box')) {
      const r = el.getBoundingClientRect()
      if (r.width && (r.right > width + 1 || r.left < -1) && !el.closest('.side-scroll, .sr-only')) out.push(el.textContent!)
    }
    return out
  })
test('on a phone no line ends inside a word: examples, explanations, readings, topics, lists', async ({ page }) => {
  await start(page)
  let seen = 0
  for (const route of ['level/N2/grammar/3', 'level/N1/grammar/6', 'level/N4/vocab/3', 'reading/n2-rd-002', 'topic/giving-receiving?level=N4', 'conjugation', 'level/N5?tab=grammar', 'level/N3/vocab/9']) {
    await openFresh(page, `./#/${route}`)
    const found = await lineEnds(page)
    seen += found.seen
    expect.soft(found.wrong, route).toEqual([])
    expect.soft(await cutOff(page), route).toEqual([])
  }
  expect(seen).toBeGreaterThan(150)
})

for (const type of ['grammarFill', 'order', 'typedCloze', 'spot']) {
  test(`on a phone a question (${type}) fits, and no line ends inside a word`, async ({ page }) => {
    await start(page)
    const progress = page.getByTestId('quiz-progress').first()
    await page.goto(`./#/quiz/take/7?src=grammar:N4:3,grammar:N2:3,grammar:N1:6&types=${type}&n=5&order=mixed&mode=practice&v=3&rd=chinese&seed=7`)
    await page.getByTestId('quiz-begin').click()
    await page.evaluate(() => document.fonts.ready)
    for (let i = 1; i <= 5; i++) {
      await expect(page.getByTestId('question')).toHaveAttribute('data-type', type === 'grammarFill' ? 'fill' : type)
      await expect(progress).toContainText(`${i} / 5`)
      expect((await lineEnds(page)).wrong, `question ${i}`).toEqual([])
      expect(await cutOff(page), `question ${i}`).toEqual([])
      if (type === 'typedCloze') {
        await page.locator('main input[type="text"]').fill('あ')
        await page.keyboard.press('Enter')
      } else await page.keyboard.press('1')
      await expect(page.getByTestId('feedback')).toBeVisible()
      expect((await lineEnds(page)).wrong, `question ${i}, answered`).toEqual([])
      expect(await cutOff(page), `question ${i}, answered`).toEqual([])
      await page.keyboard.press('Enter')
    }
  })
}

/** Vocab, grammar and topic pages of every level, and some in the English version, where the labels are longer. */
const PAGES: Record<string, string[]> = {
  N5: ['level/N5/vocab/5', 'level/N5/vocab/37', 'level/N5/grammar/3', 'level/N5/grammar/12', 'topic/sentence-basics?level=N5', 'topic/keigo?level=N5', 'topic/question-how?level=N5', 'topic/proverbs?level=N5'],
  N4: ['level/N4/vocab/5', 'level/N4/vocab/25', 'level/N4/grammar/4', 'level/N4/grammar/14', 'topic/keigo?level=N4', 'topic/kosoado?level=N4', 'topic/giving-receiving?level=N4', 'topic/loanwords?level=N4'],
  N3: ['level/N3/vocab/25', 'level/N3/vocab/73', 'level/N3/grammar/2', 'level/N3/grammar/11', 'topic/keigo?level=N3', 'topic/numbers?level=N3', 'topic/loanwords?level=N3', 'topic/confusables?level=N3'],
  N2: ['level/N2/vocab/5', 'level/N2/vocab/69', 'level/N2/grammar/3', 'level/N2/grammar/16', 'topic/keigo?level=N2', 'topic/casual?level=N2', 'topic/proverbs?level=N2', 'topic/loanwords?level=N2'],
  N1: ['level/N1/vocab/41', 'level/N1/vocab/133', 'level/N1/grammar/6', 'level/N1/grammar/13', 'topic/keigo?level=N1', 'topic/particles?level=N1', 'topic/yojijukugo?level=N1', 'topic/loanwords?level=N1'],
  English: ['level/N5/grammar/9', 'level/N3/grammar/5', 'level/N2/grammar/4', 'level/N2/grammar/13', 'level/N1/grammar/9', 'level/N1/grammar/13', 'topic/keigo?level=N4', 'topic/keigo?level=N3'],
}
const WIDTHS = [320, 344, 360, 375, 390, 412, 430]

/** An older Chrome that an earlier Playwright left on this computer; without one its tests are skipped. */
function olderChrome(): string | undefined {
  const now = chromium.executablePath()
  const [root, dir] = /^(.*[\\/])(chromium-\d+)(?=[\\/])/.exec(now)?.slice(1) ?? []
  if (!root || !existsSync(root)) return undefined
  const number = (d: string) => Number(d.split('-')[1])
  const older = readdirSync(root).filter((d) => /^chromium-\d+$/.test(d) && number(d) < number(dir))
  return older.map((d) => now.replace(dir, d)).find(existsSync)
}
const ENGINES: [name: string, open: () => Promise<Browser>, here: () => boolean][] = [
  ['Chrome', () => chromium.launch(), () => true],
  ['Chrome before 159', () => chromium.launch({ executablePath: olderChrome() }), () => olderChrome() !== undefined],
  ["Safari's engine", () => webkit.launch(), () => existsSync(webkit.executablePath())],
]
const browsers = new Map<string, Promise<Browser>>()
const browserFor = (name: string, open: () => Promise<Browser>) => {
  let b = browsers.get(name)
  if (!b) browsers.set(name, (b = open()))
  return b
}
test.afterAll(async () => {
  await Promise.all([...browsers.values()].map(async (p) => (await p).close()))
  browsers.clear()
})

for (const [name, launch, here] of ENGINES)
  for (const [level, routes] of Object.entries(PAGES))
    test(`from 320 to 430 px no line ends inside a word: ${level} pages in ${name}`, async ({ baseURL }, info) => {
      // These open their own browsers: once is enough when every browser runs this file.
      test.skip(!/^chromium(-375)?$/.test(info.project.name), 'read in the first project')
      test.skip(!here(), 'this browser is not installed')
      test.slow()
      const browser = await browserFor(name, launch)
      const page = await browser.newPage({ viewport: { width: 360, height: 740 }, baseURL, locale: 'zh-TW', serviceWorkers: 'block' })
      try {
        await start(page, level === 'English' ? 'en' : undefined)
        const wrong: string[] = []
        let ends = 0
        let readings = 0
        for (const route of routes) {
          await openFresh(page, `./#/${route}`)
          if (name.startsWith('Chrome')) {
            const found = await looseReadings(page)
            readings += found.seen
            wrong.push(...found.loose.map((x) => `${route}, loose reading: ${x}`))
          }
          wrong.push(...(await cutReadings(page)).map((x) => `${route}, reading on two lines: ${x}`))
          for (const width of WIDTHS) {
            await page.setViewportSize({ width, height: 740 })
            await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))))
            const lines = await lineEnds(page)
            ends += lines.seen
            wrong.push(...lines.wrong.map((x) => `${route}, ${width} px: ${x}`), ...(await cutOff(page)).map((x) => `${route}, ${width} px, cut off: ${x}`))
          }
        }
        info.annotations.push({ type: 'line ends', description: `${browser.version()}: ${ends} looked at, ${wrong.filter((x) => / px: /.test(x)).length} inside a word` })
        expect(wrong).toEqual([])
        expect(ends).toBeGreaterThan(500)
        if (name.startsWith('Chrome')) expect(readings).toBeGreaterThan(30)
      } finally {
        await page.close()
      }
    })

/** Explanations with a wrong sentence and the right one: chapters and grammar notes of every level, in both languages. */
const MARKED: Record<string, string[]> = {
  Chinese: [
    ...['noun-clauses?level=N5', 'done-and-change?level=N5', 'if-forms?level=N4', 'seems-heard?level=N4', 'be-let-make?level=N4', 'particles?level=N1'].map((t) => `topic/${t}`),
    ...['N5/grammar/8', 'N5/grammar/9', 'N5/grammar/10', 'N4/grammar/4', 'N4/grammar/16', 'N3/grammar/1', 'N3/grammar/14', 'N2/grammar/1', 'N2/grammar/15', 'N1/grammar/4', 'N1/grammar/10'].map((l) => `level/${l}`),
  ],
  English: [
    ...['noun-clauses?level=N5', 'done-and-change?level=N5', 'keigo?level=N1'].map((t) => `topic/${t}`),
    ...['N5/grammar/1', 'N5/grammar/5', 'N5/grammar/9', 'N4/grammar/1', 'N4/grammar/11', 'N3/grammar/7', 'N2/grammar/1', 'N1/grammar/10'].map((l) => `level/${l}`),
  ],
}

for (const [name, launch, here] of ENGINES)
  for (const [lang, routes] of Object.entries(MARKED))
    test(`at 320, 360 and 390 px ✗ and ○ stay with the start of their sentence: ${lang} in ${name}`, async ({ baseURL }, info) => {
      test.skip(!/^chromium(-375)?$/.test(info.project.name), 'read in the first project')
      test.skip(!here(), 'this browser is not installed')
      const browser = await browserFor(name, launch)
      const page = await browser.newPage({ viewport: { width: 360, height: 740 }, baseURL, locale: 'zh-TW', serviceWorkers: 'block' })
      try {
        await start(page, lang === 'English' ? 'en' : undefined)
        const wrong: string[] = []
        let [seen, wrapped] = [0, 0]
        for (const route of routes) {
          await openFresh(page, `./#/${route}`)
          for (const width of [320, 360, 390]) {
            await page.setViewportSize({ width, height: 740 })
            await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))))
            const marks = await markStarts(page)
            expect(marks.seen, route).toBeGreaterThan(0)
            seen += marks.seen
            wrapped += marks.wrapped
            wrong.push(...marks.alone.map((x) => `${route}, ${width} px: ${x}`), ...(await cutOff(page)).map((x) => `${route}, ${width} px, cut off: ${x}`))
          }
        }
        info.annotations.push({ type: 'marks', description: `${browser.version()}: ${seen} looked at, ${wrong.length} wrong` })
        expect(wrong).toEqual([])
        expect(seen).toBeGreaterThan(150)
        // A long sentence still goes on in the next line, after its first part.
        expect(wrapped).toBeGreaterThan(20)
      } finally {
        await page.close()
      }
    })
