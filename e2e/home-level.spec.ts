import { expect, test, type Page } from './test.ts'
import en from '../src/i18n/en.json' with { type: 'json' }

// "Unlock all levels" opens the levels and moves nobody: Home shows the level of the lesson or path step studied last. It
// used to jump to N1, and a beginner lost the N5 path.

const start = (page: Page, progress?: object, version = 5) =>
  page.addInitScript(
    ([settings, saved]) => {
      if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', settings!)
      if (saved && !localStorage.getItem('jlpt.progress.v1')) localStorage.setItem('jlpt.progress.v1', saved)
    },
    [JSON.stringify({ state: { lang: 'en', reader: 'other' }, version: 1 }), progress && JSON.stringify({ state: progress, version })],
  )

const today = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000)
/** The first ten words of a level, met this many days ago. */
const words = (level: string, ago: number) =>
  Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`${level}-v-${String(i + 1).padStart(4, '0')}`, { ef: 2.5, iv: 1, reps: 1, due: today - ago + 1, lapses: 0 }]))

/** Home is on the path of this level: its row, and the button of the next step. */
async function expectHome(page: Page, level: string) {
  await page.goto('./#/')
  await expect(page.getByTestId(`level-${level}`)).toHaveAttribute('aria-current', 'true')
  await expect(page.locator('.home-levels [aria-current="true"]')).toHaveCount(1)
  await expect(page.getByTestId('next-step')).toBeVisible()
  await expect(page.getByTestId('path-link')).toHaveAttribute('href', `#/path/${level}`)
}
async function unlockAll(page: Page) {
  await page.goto('./#/settings')
  const box = page.getByRole('switch', { name: en['settings.unlockAll'] }).or(page.getByRole('checkbox', { name: en['settings.unlockAll'] }))
  await box.click()
  await expect(box).toBeChecked()
}
/** Answer one question of a practice session: the first with options (which kinds come is drawn; those before are skipped). */
async function answerOne(page: Page, route: string) {
  await page.goto(`./#/${route}`)
  const option = page.getByTestId('option-0')
  for (let i = 0; i < 25; i++) {
    await expect(page.getByTestId('skip').first()).toBeVisible()
    if (await option.count()) break
    await page.getByTestId('skip').first().click()
    await page.getByTestId('next').click()
  }
  await option.click()
  await expect(page.getByTestId('feedback')).toBeVisible()
}

test('a new learner stays on N5 when all levels are opened; an N3 lesson moves Home to N3', { tag: '@live' }, async ({ page }) => {
  page.on('dialog', (d) => void d.accept())
  await start(page)
  await expectHome(page, 'N5')
  await unlockAll(page)
  await expectHome(page, 'N5')
  await expect(page.getByTestId('placement-link')).toBeVisible()
  // The levels are open: no locks on Home, and N1's page shows its lessons.
  await expect(page.locator('.home-levels')).not.toContainText(en['common.locked'])
  await page.goto('./#/level/N1')
  await expect(page.getByTestId('next-step')).toBeVisible()
  // A new quiz is proposed on N5 as well.
  await page.goto('./#/quiz')
  await expect(page.getByTestId('quiz-summary')).toContainText('N5')
  // To look at a level is not to study it.
  await page.goto('./#/level/N1/vocab/1')
  await expect(page.getByTestId('practice').first()).toBeVisible()
  await expectHome(page, 'N5')

  await answerOne(page, 'practice/N3/vocab/1')
  await expectHome(page, 'N3')
  await page.reload()
  await expectHome(page, 'N3')
  await answerOne(page, 'practice/N5/vocab/1')
  await expectHome(page, 'N5')
})

test('a learner with N5 progress, saved by the version before, stays on N5; the setting on or off', async ({ page }) => {
  await start(page, { cards: words('n5', 2), days: {}, mistakes: {}, checkpoints: {}, unlocked: ['N5'], done: { kana: { at: Date.now() - 5 * 86_400_000, score: 100 } }, skipped: {} })
  await expectHome(page, 'N5')
  await unlockAll(page)
  await expectHome(page, 'N5')
  await page.reload()
  await expectHome(page, 'N5')
  // Nothing was lost on the way.
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('jlpt.progress.v1')!))
  expect(Object.keys(saved.state.cards)).toHaveLength(10)
  expect(saved.state.last).toBe('N5')
})

test('a save of someone who studies N3 with all levels open shows N3, not N1', async ({ page }) => {
  await start(page, { cards: { ...words('n5', 40), ...words('n3', 1) }, days: {}, mistakes: {}, checkpoints: {}, unlocked: ['N5'], done: {}, skipped: {} })
  await unlockAll(page)
  await expectHome(page, 'N3')
})

test('a quiz over another level does not move Home; a level opened by a test does', async ({ page }) => {
  page.on('dialog', (d) => void d.accept())
  await start(page, { cards: words('n5', 2), days: {}, mistakes: {}, checkpoints: {}, unlocked: ['N5'], done: {}, skipped: {} })
  await unlockAll(page)
  await page.goto('./#/quiz/take/5?src=vocab:N1:1&types=meaning&n=5&order=mixed&mode=practice&v=3&rd=other&seed=5')
  await page.locator('main').getByRole('button', { name: /^Start/ }).first().click()
  await expect(page.getByTestId('question')).toBeVisible()
  await page.keyboard.press('1')
  await expect(page.getByTestId('feedback')).toBeVisible()
  await expectHome(page, 'N5')
})

test('before the first lesson, Home shows the level the placement test opened', async ({ page }) => {
  await start(page, { cards: {}, days: {}, mistakes: {}, checkpoints: {}, unlocked: ['N5', 'N4', 'N3'], done: {}, skipped: {} })
  await expectHome(page, 'N3')
  await unlockAll(page)
  await expectHome(page, 'N3')
})
