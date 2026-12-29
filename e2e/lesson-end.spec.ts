import { readFileSync } from 'node:fs'
import en from '../src/i18n/en.json' with { type: 'json' }
import zh from '../src/i18n/zh-Hant.json' with { type: 'json' }
import { expect, test, type Page } from './test.ts'

// The end of a lesson exercise: what is left of the lesson is said, and the main button does what comes next; a round with
// every question type switched off says that this is why.

const words = { en, 'zh-Hant': zh }
type Lang = keyof typeof words
const say = (lang: Lang, key: keyof typeof en, n: number) => words[lang][key].replace('{n}', String(n))
const today = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000)

const start = (page: Page, settings: object = {}, progress: object = {}) =>
  page.addInitScript(
    ([settings, progress]) => {
      if (localStorage.getItem('jlpt.settings.v1')) return
      localStorage.setItem('jlpt.settings.v1', settings)
      localStorage.setItem('jlpt.progress.v1', progress)
      Object.defineProperty(speechSynthesis, 'speak', { value: () => {} })
    },
    [
      JSON.stringify({ state: { lang: 'zh-Hant', reader: 'other', unlockAll: true, ...settings }, version: 1 }),
      JSON.stringify({ state: { cards: {}, mistakes: {}, ...progress }, version: 2 }),
    ] as const,
  )
const question = (page: Page) => page.getByTestId('question')
const end = (page: Page) => page.getByTestId('session-summary')

/** The lesson's exercise with a card for each of these words, answered with "remembered" or "forgotten". */
async function cards(page: Page, route: string, ids: string[], grade: (id: string, i: number) => 1 | 4) {
  // (A new page: no question is asked about leaving the exercise that is open.)
  await page.goto('about:blank')
  await page.goto(`./#/${route}`)
  await expect(question(page)).toBeVisible()
  const key = `jlpt.resume:/${route}:session`
  await expect.poll(() => page.evaluate((k) => sessionStorage.getItem(k) !== null, key)).toBe(true)
  await page.evaluate(
    ([key, ids]) => {
      const saved = JSON.parse(sessionStorage.getItem(key as string)!)
      sessionStorage.setItem(key as string, JSON.stringify({ ...saved, index: 0, questions: (ids as string[]).map((id) => ({ kind: 'flash', qid: `f-${id}`, key: `f-${id}`, itemIds: [id] })) }))
    },
    [key, ids] as const,
  )
  await page.reload()
  for (const [i, id] of ids.entries()) {
    await expect(question(page)).toHaveAttribute('data-kind', 'flash')
    await page.getByTestId('flash-flip').click()
    await page.getByTestId(`grade-${grade(id, i)}`).click()
  }
  await expect(end(page)).toBeVisible()
}
/** The words of the lesson. */
const WORDS = (JSON.parse(readFileSync('src/data/vocab/n5.json', 'utf8')) as { id: string; lesson: number }[]).filter((v) => v.lesson === 2).map((v) => v.id)
const buttons = (page: Page) => end(page).locator('a, button').evaluateAll((els) => els.filter((e) => e.checkVisibility()).map((e) => (e.textContent ?? '').trim()))

for (const [lang, theme, size] of [
  ['zh-Hant', 'light', { width: 360, height: 640 }],
  ['en', 'dark', { width: 1452, height: 900 }],
] as const)
  test(`a word lesson (${lang}): what is left, then finished and on to the next step`, async ({ page }) => {
    await page.setViewportSize(size)
    await start(page, { lang, theme })
    const route = 'practice/N5/vocab/2'
    // One round, everything right: some words of the lesson did not come up.
    await cards(page, route, WORDS.slice(0, 6), () => 4)
    const left = WORDS.length - 6
    await expect(page.getByTestId('lesson-left')).toHaveText(say(lang, 'practice.summary.left', left))
    await expect(end(page)).toContainText('100%')
    await expect(page.getByTestId('lesson-finished')).toHaveCount(0)
    expect((await buttons(page))[0]).toBe(words[lang]['practice.summary.round'])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/6-left-${size.width}.png` })

    // 「再練一輪」 brings the words that are left. Answering all of them finishes the lesson.
    await page.getByTestId('session-again').click()
    await expect(question(page)).toBeVisible()
    const asked = await page.evaluate((k) => (JSON.parse(sessionStorage.getItem(k)!) as { questions: { itemIds: string[] }[] }).questions.flatMap((q) => q.itemIds), `jlpt.resume:/${route}:session`)
    const rest = WORDS.slice(6)
    expect(rest.filter((id) => asked.includes(id)).length).toBeGreaterThan(Math.min(rest.length, 10) - 3)
    await cards(page, route, rest, (_, i) => (i === 0 ? 1 : 4))
    await expect(page.getByTestId('lesson-left')).toHaveText(say(lang, 'practice.summary.toRepeat', 1))
    expect((await buttons(page))[0]).toBe(words[lang]['practice.summary.round'])
    await cards(page, route, [rest[0]], () => 4)
    await expect(page.getByTestId('lesson-left')).toHaveCount(0)
    await expect(page.getByTestId('lesson-finished')).toHaveText(words[lang]['practice.summary.finished'])
    await expect(end(page).locator('a, button').first()).toHaveAttribute('data-testid', 'to-next-step')
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/6-finished-${size.width}.png` })
    await page.getByTestId('to-next-step').click()
    await expect(page).not.toHaveURL(/practice\/N5\/vocab\/2$/)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })

for (const [lang, theme, size] of [
  ['zh-Hant', 'dark', { width: 360, height: 640 }],
  ['en', 'light', { width: 1452, height: 900 }],
] as const)
  test(`every question type off (${lang}): the exercise says so and leads to Settings`, async ({ page }) => {
    await page.setViewportSize(size)
    const { PRACTICE_TYPES } = await import('../src/lib/practiceTypes.ts')
    await start(page, { lang, theme, typeScope: 'jlpt', offTypes: [...PRACTICE_TYPES] }, { mistakes: { 'n5-v-0058': { n: 1, at: 1 } }, cards: { 'n5-v-0058': { ef: 2.5, iv: 1, reps: 1, due: today - 1, lapses: 0 } } })
    for (const route of ['practice/N5/vocab/2', 'practice/N5/grammar/2', 'practice/N5/kanji/2']) {
      await page.goto(`./#/${route}`)
      const off = page.getByTestId('types-off')
      await expect(off, route).toContainText(words[lang]['practice.typesOff'])
      await expect(page.getByText(words[lang]['practice.empty'])).toHaveCount(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    }
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/9-off-${size.width}.png` })
    await page.getByTestId('types-off').getByRole('link', { name: words[lang]['practice.typesOff.settings'] }).click()
    await expect(page).toHaveURL(/#\/settings/)
    await expect(page.getByTestId('type-switches')).toBeVisible()
  })
