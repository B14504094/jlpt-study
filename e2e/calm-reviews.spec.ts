import { readFile } from 'node:fs/promises'
import en from '../src/i18n/en.json' with { type: 'json' }
import zh from '../src/i18n/zh-Hant.json' with { type: 'json' }
import { lineEnds } from './line-ends.ts'
import { expect, test, type Page } from './test.ts'

// Reviews without a pile: no number of what is waiting, one round a day, and three due cards among the questions of a lesson.
type Card = { ef: number; iv: number; reps: number; due: number; lapses: number }
const today = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000)
const key = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
const card = (late: number, iv = 1, reps = 1): Card => ({ ef: 2.5, iv, reps, due: today - late, lapses: reps ? 0 : 1 })
const items = async (kind: 'vocab' | 'grammar' | 'kanji', level: string): Promise<{ id: string; lesson: number }[]> => {
  const f = JSON.parse(await readFile(`src/data/${kind}/${level}.json`, 'utf8'))
  return Array.isArray(f) ? f : (f.points ?? f.kanji)
}
/** Half through N5: the words and points of its first lessons, 333 of them due. */
async function halfway(n = 333): Promise<Record<string, Card>> {
  const words = (await items('vocab', 'n5')).filter((v) => v.lesson <= 38)
  const points = (await items('grammar', 'n5')).filter((p) => p.lesson <= 8)
  const ids = [...points, ...words].map((x) => x.id)
  return Object.fromEntries(ids.map((id, i) => [id, i < n ? card(i % 40, [1, 6, 15][i % 3], i % 9 ? 1 + (i % 3) : 0) : card(-9, 15, 3)]))
}
const start = (page: Page, progress: object = {}, settings: object = {}) =>
  page.addInitScript(
    ([settings, progress]) => {
      if (localStorage.getItem('jlpt.settings.v1')) return
      localStorage.setItem('jlpt.settings.v1', settings)
      localStorage.setItem('jlpt.progress.v1', progress)
    },
    [
      JSON.stringify({ state: { lang: 'zh-Hant', reader: 'chinese', unlockAll: true, ...settings }, version: 1 }),
      JSON.stringify({ state: { cards: {}, mistakes: {}, days: {}, checkpoints: {}, unlocked: ['N5'], conj: {}, done: {}, skipped: {}, speed: {}, ...progress }, version: 8 }),
    ] as const,
  )
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('jlpt.progress.v1')!).state) as Promise<{ cards: Record<string, Card>; mistakes: object; round?: { day: string; n: number; done?: boolean }; done: object }>
const main = (page: Page) => page.locator('main')
const dots = (page: Page) => page.getByTestId('nav-dot')

/** Answers the questions of a session one after the other until its summary; the first `wrong` cards are "forgotten". */
async function answerAll(page: Page, wrong = 0) {
  for (let i = 0; i < 60; i++) {
    if (await page.getByTestId('session-summary').isVisible()) return i
    const q = page.getByTestId('question')
    if ((await q.getAttribute('data-kind')) === 'flash') {
      await page.getByTestId('flash-flip').click()
      await page.getByTestId(i < wrong ? 'grade-1' : 'grade-4').click()
    } else {
      await page.getByTestId('skip').click()
      await page.getByTestId('next').click()
    }
  }
  throw new Error('no end')
}

const LANGS = [['zh-Hant', zh, 'chinese'], ['en', en, 'other']] as const

for (const [lang, words, reader] of LANGS)
  test(`333 cards due: no number anywhere, one round, then quiet until tomorrow (${lang})`, async ({ page }) => {
    const cards = await halfway()
    await start(page, { cards, mistakes: { 'n5-v-0001': { n: 1, at: 1 }, 'n5-v-0002': { n: 2, at: 2 } }, days: { [key]: 3 } }, { lang, reader })
    await page.goto('./#/')
    const review = page.getByTestId('home-review')
    await expect(review).toHaveText(`${words['review.today']}${words['review.start']}`)
    await expect(page.getByTestId('next-step')).toBeVisible()
    await expect(dots(page).filter({ visible: true })).toHaveCount(2)
    expect(await page.locator('body').innerText()).not.toMatch(/99\+|333/)
    await page.goto('./#/mistakes')
    await expect(page.getByTestId('mistakes-practice')).toHaveText(words['mistakes.practice'])
    await page.goto('./#/')
    await review.getByRole('link').click()
    await expect(page.getByTestId('review-state')).toHaveText(words['review.today'])
    expect(await main(page).innerText()).not.toMatch(/\d/)
    await page.getByTestId('review-start').click()
    await expect(page.getByText(words['practice.progress'].replace('{a}', '1').replace('{b}', '20'))).toBeVisible()
    await answerAll(page, 2)
    const summary = page.getByTestId('session-summary')
    await expect(summary).toContainText(words['review.done'])
    await expect(summary.getByRole('button', { name: words['review.again'] })).toBeVisible()
    await summary.getByRole('link', { name: words['practice.summary.done'] }).click()
    await expect(review).toHaveText(`${words['review.done']}${words['review.again']}`)
    // Only the mistakes have a dot now.
    await expect(dots(page).filter({ visible: true })).toHaveCount(1)
    const after = await saved(page)
    expect(after.round).toMatchObject({ day: key, done: true })
    expect(Object.keys(after.cards).sort()).toEqual(Object.keys(cards).sort())
    // Another round for those who want one; then tomorrow it starts anew.
    await review.getByRole('link').click()
    await expect(page.getByTestId('review-state')).toHaveText(words['review.done'])
    await page.getByTestId('review-start').click()
    await expect(page.getByTestId('question')).toBeVisible()
    await page.clock.install({ time: Date.now() + 86_400_000 })
    await page.goto('about:blank')
    await page.goto('./#/')
    await expect(review).toHaveText(`${words['review.today']}${words['review.start']}`)
  })

test('a round that was left has its other cards when it goes on; the size is in Settings', async ({ page }) => {
  page.on('dialog', (d) => d.accept())
  await start(page, { cards: await halfway(), round: { day: key, n: 12 } })
  await page.goto('./#/review')
  await page.getByTestId('review-start').click()
  await expect(page.getByText(zh['practice.progress'].replace('{a}', '1').replace('{b}', '8'))).toBeVisible()
  await page.goto('./#/settings')
  await page.getByRole('radiogroup', { name: zh['settings.round'] }).or(page.getByLabel(zh['settings.round'])).getByText('30').click()
  await page.goto('./#/review')
  await page.getByTestId('review-start').click()
  await expect(page.getByText(zh['practice.progress'].replace('{a}', '1').replace('{b}', '18'))).toBeVisible()
})

test('a brand new learner hears nothing of reviews', async ({ page }) => {
  await start(page)
  await page.goto('./#/')
  await expect(page.getByTestId('next-step')).toBeVisible()
  await expect(page.getByTestId('home-review')).toHaveCount(0)
  await expect(dots(page)).toHaveCount(0)
  await page.goto('./#/practice/N5/vocab/1')
  await expect(page.getByTestId('question')).toBeVisible()
  await expect(page.getByTestId('q-label')).toHaveCount(0)
})

test('an old save in the middle of a review goes on where it was, and ends the round of today', async ({ page }) => {
  // As the version before saved it: a run in the tab, no round in the progress.
  await start(page, { cards: { 'n5-v-0001': card(3), 'n5-v-0002': card(2), 'n5-v-0003': card(2) } })
  await page.goto('./#/')
  await page.evaluate(() => {
    const questions = ['n5-v-0001', 'n5-v-0002'].map((id) => ({ kind: 'flash', qid: `flash:${id}`, itemIds: [id] }))
    sessionStorage.setItem('jlpt.resume:/review:run', JSON.stringify({ seed: 5, questions }))
    sessionStorage.setItem('jlpt.resume:/review:session', JSON.stringify({ questions, index: 1, selected: null, typed: '', feedback: null, results: [{ correct: true, missedIds: [] }] }))
  })
  await page.goto('./#/review')
  await expect(page.getByTestId('question')).toHaveAttribute('data-items', 'n5-v-0002')
  await answerAll(page)
  await expect(page.getByTestId('session-summary')).toContainText(zh['practice.summary.perfect'])
  expect((await saved(page)).round).toMatchObject({ day: key, done: true })
})

test.describe('three due cards in a lesson, after its first four questions', () => {
  for (const [name, route, settings] of [
    ['words, a reader of Chinese', 'practice/N5/vocab/39', {}],
    ['grammar, another learner', 'practice/N5/grammar/9', { reader: 'other', lang: 'en' }],
    ['kanji, another learner', 'practice/N5/kanji/3', { reader: 'other' }],
    ['words of N4 after N5', 'practice/N4/vocab/2', {}],
  ] as const)
    test(name, async ({ page }) => {
      const cards = await halfway(200)
      const [, level, kind, lesson] = route.split('/')
      const own = (await items(kind as 'vocab', level.toLowerCase())).filter((x) => x.lesson === Number(lesson))
      // Two of the lesson's own are due as well: they are not cards of other lessons.
      for (const x of own.slice(0, 2)) cards[x.id] = card(50, 1, 0)
      await start(page, { cards }, settings)
      await page.goto(`./#/${route}`)
      const q = page.getByTestId('question')
      const label = ('lang' in settings ? en : zh)['q.label.review']
      const asked: string[] = []
      await expect(q).toBeVisible()
      const total = Number(/(\d+)\D*$/.exec(await page.locator('.stage-bar').innerText())![1])
      let last = 0
      for (let i = 1; asked.length < 3; i++) {
        const due = (await page.getByTestId('q-label').allInnerTexts()).includes(label)
        if (due) {
          expect(i).toBeGreaterThan(Math.max(4, last + 1))
          expect(i).toBeLessThan(total)
          last = i
          await expect(q).toHaveAttribute('data-kind', 'mc')
          asked.push((await q.getAttribute('data-items'))!)
          expect((await lineEnds(page)).wrong).toEqual([])
        }
        await page.getByTestId(due ? 'option-0' : 'skip').click()
        await page.getByTestId('next').click()
      }
      await expect(page.getByTestId('q-label').filter({ hasText: label })).toHaveCount(0)
      expect(new Set(asked).size).toBe(3)
      for (const id of asked) expect(own.map((x) => x.id)).not.toContain(id)
      // The answers count for those cards: one that was right is not due any more, one that was wrong is a mistake.
      const s = await saved(page)
      for (const id of asked) expect(s.cards[id].due > today || id in s.mistakes, id).toBe(true)
      // They come on top of the lesson's own ten or more.
      expect(total).toBeGreaterThanOrEqual(13)
    })

  test('a reload goes on with the same cards, and the answer shows them', async ({ page }) => {
    await start(page, { cards: await halfway(200) })
    await page.goto('./#/practice/N5/vocab/39')
    const q = page.getByTestId('question')
    const label = page.getByTestId('q-label').filter({ hasText: zh['q.label.review'] })
    await expect(q).toBeVisible()
    while (!(await label.count())) {
      await page.getByTestId('skip').click()
      await page.getByTestId('next').click()
    }
    const id = await q.getAttribute('data-items')
    await page.reload()
    await expect(q).toHaveAttribute('data-items', id!)
    await expect(label).toBeVisible()
    await page.getByTestId('option-0').click()
    await expect(page.getByTestId('next')).toBeVisible()
  })

  test('a lesson does not wait for them on a connection that does not load them', async ({ page }) => {
    await start(page, { cards: { 'n3-v-0400': card(5), 'n3-v-0500': card(5) } })
    await page.route(/\/assets\/n3\//, () => {})
    await page.goto('./#/practice/N5/vocab/1')
    await expect(page.getByTestId('question')).toBeVisible({ timeout: 8000 })
    await expect(page.getByTestId('q-label')).toHaveCount(0)
  })
})

for (const size of [{ width: 360, height: 640 }, { width: 1452, height: 900 }])
  for (const colorScheme of ['light', 'dark'] as const)
    test(`Home before and after the round, ${size.width} px, ${colorScheme}: no split word, no sideways scroll`, async ({ page }) => {
      await page.setViewportSize(size)
      await page.emulateMedia({ colorScheme })
      await start(page, { cards: await halfway() }, { lang: size.width > 1000 ? 'en' : 'zh-Hant' })
      for (const done of [false, true]) {
        await page.goto('./#/')
        await expect(page.getByTestId('home-review')).toBeVisible()
        await page.evaluate(() => document.fonts.ready)
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
        expect((await lineEnds(page)).wrong).toEqual([])
        const link = (await page.getByTestId('home-review').getByRole('link').boundingBox())!
        expect(link.height).toBeGreaterThanOrEqual(44)
        if (!done) {
          await page.evaluate((key) => {
            const p = JSON.parse(localStorage.getItem('jlpt.progress.v1')!)
            p.state.round = { day: key, n: 20, done: true }
            localStorage.setItem('jlpt.progress.v1', JSON.stringify(p))
          }, key)
          await page.goto('about:blank')
        }
      }
    })
