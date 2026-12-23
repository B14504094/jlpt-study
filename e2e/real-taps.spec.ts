import { expect, test, type Page } from '@playwright/test'
import zh from '../src/i18n/zh-Hant.json' with { type: 'json' }
import { answerByTouch, tap, type } from './taps.ts'

// Home, the path, lessons, words and practice on an iPhone with Safari's bars (390×664), with taps on the screen and
// key presses only.
test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true })

const start = (page: Page, state: object = {}, progress?: object) =>
  page.addInitScript(
    ([state, progress]) => {
      if (localStorage.getItem('jlpt.settings.v1')) return
      localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader: 'chinese', ...state }, version: 1 }))
      if (progress) localStorage.setItem('jlpt.progress.v1', JSON.stringify({ state: progress, version: 5 }))
    },
    [state, progress] as const,
  )
const hash = (page: Page) => page.evaluate(() => location.hash)
const nav = (page: Page, name: string) => page.locator('nav.fixed').getByRole('link', { name })

test('by touch: Home, the path and its menus, and back', { tag: '@live' }, async ({ page }) => {
  await start(page)
  await page.goto('./#/')
  // The next step, from Home and from the path.
  await tap(page, page.getByTestId('next-step'))
  await expect.poll(() => hash(page)).toBe('#/kana')
  await tap(page, nav(page, zh['nav.home']))
  await tap(page, page.getByRole('link', { name: zh['path.open'].replace('{level}', 'N5') }))
  await expect.poll(() => hash(page)).toBe('#/path/N5')
  // Skip from the menu; a tap elsewhere closes it and does nothing else.
  await tap(page, page.getByTestId('menu-kana'))
  await expect(page.getByTestId('skip-kana')).toBeVisible()
  await tap(page, page.locator('main h1'))
  await expect(page.getByTestId('skip-kana')).toHaveCount(0)
  await tap(page, page.getByTestId('menu-kana'))
  await tap(page, page.getByTestId('skip-kana'))
  await expect(page.getByTestId('step-kana')).toHaveAttribute('data-skipped', 'true')
  await expect(page.getByTestId('path-next')).toHaveAttribute('href', '#/topic/pronunciation?level=N5')
  await tap(page, page.getByTestId('menu-kana'))
  await tap(page, page.getByTestId('stage-start').getByTestId('unskip-kana'))
  await expect(page.getByTestId('step-kana')).toHaveAttribute('data-skipped', 'false')
  // A folded stage opens, and a step of it leads to its lesson.
  const second = page.locator('[data-testid^="stage-toggle-"]').nth(1)
  await tap(page, second)
  await expect(second).toHaveAttribute('aria-expanded', 'true')
  await tap(page, page.getByTestId('step-vocab:1'))
  await expect.poll(() => hash(page)).toBe('#/level/N5/vocab/1')
})

test('by touch: a grammar lesson, its next lesson, and practice to the end', { tag: '@live' }, async ({ page }) => {
  await start(page)
  await page.goto('./#/level/N5/grammar/2')
  const first = page.getByTestId('point').first()
  await tap(page, first.getByTestId('more').locator('summary'))
  await expect(first.getByText(zh['grammar.explanation'], { exact: true })).toBeVisible()
  await tap(page, first.getByTestId('point-link'))
  await expect(page.getByTestId('grammar-page')).toBeVisible()
  await tap(page, page.getByRole('link', { name: zh['common.back'], exact: true }))
  await expect.poll(() => hash(page)).toBe('#/level/N5/grammar/2')
  // (The page of the point stays until the lesson has arrived, and has a practice button of its own.)
  await expect(page.getByTestId('grammar-page')).toHaveCount(0)
  await tap(page, page.getByTestId('practice'))
  await expect(page.getByTestId('question')).toBeVisible()
  let n = 0
  while (await answerByTouch(page, n % 4)) n++
  expect(n).toBeGreaterThanOrEqual(5)
  await expect(page.getByTestId('session-summary')).toBeVisible()
})

test('by touch: a word from its lesson, its forms and its practice, with a skipped question', { tag: '@live' }, async ({ page }) => {
  await start(page, { lang: 'en', reader: 'other' })
  await page.goto('./#/level/N5/vocab/19')
  const verb = page.locator('[id="n5-v-0390"]').getByTestId('word-link')
  await tap(page, (await verb.count()) ? verb : page.getByTestId('word-link').first())
  await expect(page.getByTestId('word-page')).toBeVisible()
  // (The speaker is there only on a device with a Japanese voice; GitHub's machine has none.)
  const speaker = page.locator('main h1 + button')
  if (await speaker.count()) await tap(page, speaker)
  await tap(page, page.getByTestId('practice'))
  await expect(page.getByTestId('question')).toBeVisible()
  await tap(page, page.getByTestId('skip'))
  await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'skipped')
  await tap(page, page.getByTestId('next'))
  for (let i = 0; i < 4; i++) expect(await answerByTouch(page, i)).not.toBeNull()
})

test('by keyboard: a typed answer, the number keys, Enter and S', { tag: '@live' }, async ({ page }) => {
  await start(page)
  await page.goto('./#/quiz/take/7?src=vocab:N5:27&types=typedReading&n=3&order=mixed&mode=practice&v=3&rd=other&seed=7')
  await tap(page, page.getByTestId('quiz-begin'))
  await tap(page, page.locator('.typed-squares .sq-now'))
  await type(page, 'gakkou')
  await expect(page.getByTestId('reading-input')).toHaveValue('がっこう')
  await expect(page.locator('.typed-squares .sq-ch')).toHaveText([...'がっこう'])
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('feedback')).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('feedback')).toHaveCount(0)

  await page.goto('./#/quiz/take/8?src=vocab:N5:27&types=kanjiReading&n=3&order=mixed&mode=practice&v=3&rd=other&seed=8')
  await tap(page, page.getByTestId('quiz-begin'))
  await expect(page.getByTestId('question')).toHaveAttribute('data-kind', 'mc')
  await page.keyboard.press('2')
  await expect(page.getByTestId('feedback')).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('feedback')).toHaveCount(0)
  await page.keyboard.press('s')
  await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'skipped')
})
