import { expect, test, type Page } from './test.ts'
import { openStages } from './path.ts'
import { answerHandsOn } from './handsOn.ts'

// The N5 path: conjugation lessons (lesson page, drill with Skip, 80% finishes the step), review steps
// (a quiz on the steps since the last review), and the level page showing the path progress.
const start = (page: Page, lang: 'en' | 'zh-Hant' = 'en') =>
  page.addInitScript((lang) => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang }, version: 1 }))
  }, lang)

/** What a question asks, to recognise it on the second run of the same seed. */
const fingerprint = async (page: Page) => {
  const q = page.getByTestId('question')
  // A dictation question hides its word, so the text alone does not tell two of them apart.
  return `${await q.getAttribute('data-type')} ${await q.getAttribute('data-items')} ${await q.innerText()}`
}

/**
 * Answer the session on the screen. With `known`, answer each question from it; otherwise answer the first
 * option (or a wrong word) and note the right answer from the feedback. Returns the answers. After `most` of them,
 * the rest is skipped.
 */
async function answerAll(page: Page, known?: Map<string, string>, most = Infinity): Promise<Map<string, string>> {
  const learned = new Map<string, string>()
  const end = page.getByTestId('session-summary').or(page.getByTestId('quiz-results'))
  for (let i = 0; i < 40; i++) {
    const question = page.getByTestId('question')
    await expect(question.or(end)).toBeVisible()
    if (await end.isVisible()) return learned
    if (i >= most) {
      await page.getByTestId('skip').click()
      await page.getByTestId('next').click()
      continue
    }
    const key = await fingerprint(page)
    const right = known?.get(key)
    const kind = await question.getAttribute('data-kind')
    if (kind === 'write' || kind === 'parts' || kind === 'memory') {
      // Tracing and memory pairs are answered right; a kanji is built from the parts learned the first time.
      const answer = await answerHandsOn(page, kind, right)
      if (kind === 'parts') learned.set(key, answer!)
      continue
    } else if (kind === 'build') {
      // Tap the tiles in the known order, or as shown; the book's order is revealed after checking.
      const order = right ? right.split(',') : null
      const n = await page.locator('[data-testid^="tile-"]').count()
      for (let k = 0; k < n; k++) await page.getByTestId(`tile-${order ? order[k] : k}`).click()
      await page.getByTestId('build-check').click()
      await expect(page.getByTestId('feedback')).toBeVisible()
      learned.set(key, (await page.getByTestId('build-answer').getAttribute('data-answer'))!)
    } else if (kind === 'type') {
      await page.getByTestId('reading-input').fill(right ?? 'ああ')
      await page.getByTestId('reading-input').press('Enter')
      await expect(page.getByTestId('feedback')).toBeVisible()
      learned.set(key, (await page.getByTestId('type-answer').getAttribute('data-reading'))!)
    } else {
      const options = page.locator('button[data-testid^="option-"]')
      await expect(options.first()).toBeVisible()
      await page.getByTestId(right ?? 'option-0').click()
      await expect(page.getByTestId('feedback')).toBeVisible()
      learned.set(key, (await page.locator('button[data-testid^="option-"][data-correct="true"]').getAttribute('data-testid'))!)
    }
    if (right) await expect(page.getByTestId('feedback'), `${kind} ${right}: ${key}`).toHaveAttribute('data-correct', 'true')
    await page.getByTestId('next').click()
  }
  throw new Error('the session did not end')
}

test('a conjugation lesson: rule, table and examples, a drill with Skip, and 80% finishes the step', { tag: '@live' }, async ({ page }) => {
  await start(page)
  await page.goto('./#/path/N5')
  await openStages(page)
  const step = page.getByTestId('step-conjugation:te')
  await expect(step).toContainText('て-form')
  await expect(step).toHaveAttribute('data-complete', 'false')
  await step.click()

  await expect(page).toHaveURL(/#\/level\/N5\/conjugation\/te$/)
  await expect(page.getByTestId('lesson-rule')).toContainText('Group 1')
  await expect(page.getByTestId('lesson-table')).toContainText('Group 3')
  await expect(page.getByTestId('sound-table')).toContainText('んで')
  await expect(page.getByTestId('lesson-examples').locator('li')).toHaveCount(4)
  await expect(page.getByTestId('lesson-reference')).toHaveAttribute('href', '#/conjugation#form-te')

  // Skip a question, and fail the drill: the step stays open.
  await page.getByTestId('lesson-start').click()
  await expect(page.getByTestId('question')).toBeVisible()
  await page.getByTestId('skip').click()
  await page.getByTestId('next').click()
  await answerAll(page)
  await expect(page.getByTestId('session-summary')).toBeVisible()

  // The same questions again (same seed): first note the answers, then pass.
  await page.goto('./#/level/N5/conjugation/te/drill?seed=4242')
  const answers = await answerAll(page)
  await page.goto('./#/level/N5')
  await page.goto('./#/level/N5/conjugation/te/drill?seed=4242')
  await answerAll(page, answers)
  await expect(page.getByTestId('session-summary')).toContainText('100%')
  // Enough was right: the one main button goes on (it repeats the practice until then).
  await expect(page.locator('main :is(a, button).bg-act')).toHaveText(['Next step'])

  await page.goto('./#/level/N5/conjugation/te')
  await expect(page.getByTestId('lesson-passed')).toBeVisible()
  await page.goto('./#/path/N5')
  await openStages(page)
  await expect(page.getByTestId('step-conjugation:te')).toHaveAttribute('data-complete', 'true')
  // The free drill of all forms is still there.
  await expect(page.getByTestId('step-conjugation')).toHaveCount(0)
})

test('the verb-groups lesson marks the Group 1 verbs that look like Group 2', async ({ page }) => {
  await start(page, 'zh-Hant')
  await page.goto('./#/level/N5/conjugation/groups')
  await expect(page.getByTestId('lesson-table')).toContainText('第Ⅰ類')
  // The look-alikes are named in the lesson, before the words themselves are taught.
  for (const k of ['帰', '入', '走', '知']) await expect(page.getByTestId('lesson-table')).toContainText(k)
  await page.getByTestId('lesson-start').click()
  const question = page.getByTestId('question')
  await expect(question).toBeVisible()
  await expect(question).toContainText(/哪一類|不同類/)
})

test('a review step quizzes the steps since the last review; passing it finishes the step', { tag: '@live' }, async ({ page }) => {
  await start(page)
  await page.goto('./#/path/N5')
  await openStages(page)
  const review = page.getByTestId('step-review:2')
  await expect(review).toContainText('Review 2')
  await review.click()
  await expect(page).toHaveURL(/#\/level\/N5\/review\/2\/\d+$/)
  const url = page.url()
  await expect(page.getByTestId('review-covers')).toContainText('Vocabulary 6')
  await expect(page.getByTestId('review-covers')).toContainText('Verb groups')
  // Its name stands once, as the title of the page.
  await expect(page.locator('main').getByText('Review 2', { exact: true })).toHaveCount(1)
  await page.getByTestId('quiz-begin').click()
  const answers = await answerAll(page)
  await expect(page.getByTestId('review-verdict')).toHaveAttribute('data-passed', 'false')
  await expect(page.locator('main :is(a, button).bg-act')).toHaveAttribute('data-testid', 'quiz-retry-wrong')

  // A reload of the same address gives the same questions. Five right ones and the rest skipped: all of the answers were
  // right, but nobody finishes a step by skipping.
  await page.goto(url)
  await page.reload()
  await page.getByTestId('quiz-begin').click()
  await answerAll(page, answers, 5)
  await expect(page.getByTestId('quiz-percent')).toHaveText('100%')
  await expect(page.getByTestId('quiz-score')).toHaveText(/^5 of 5 correct · \d+ skipped$/)
  await expect(page.getByTestId('review-verdict')).toHaveAttribute('data-passed', 'false')
  await expect(page.getByTestId('review-verdict')).toContainText('80% of all the questions')
  await expect(page.getByTestId('quiz-retry-wrong')).toContainText('Answer the skipped ones')

  await page.goto(url)
  await page.reload()
  await page.getByTestId('quiz-begin').click()
  await answerAll(page, answers)
  await expect(page.getByTestId('review-verdict')).toHaveAttribute('data-passed', 'true')
  // The step is done: the one main button goes on along the path.
  await expect(page.locator('main :is(a, button).bg-act')).toHaveText(['Back to the study path'])
  // Not one of the learner's own quizzes.
  await expect(page.getByTestId('share')).toHaveCount(0)
  await page.getByTestId('quiz-leave').click()
  await expect(page).toHaveURL(/#\/path\/N5/)
  await openStages(page)
  await expect(page.getByTestId('step-review:2')).toHaveAttribute('data-complete', 'true')

  // The level page shows the path progress.
  await page.goto('./#/level/N5')
  await expect(page.locator('main')).toContainText('1 of 123 steps done')
})

test('a save from before the lessons keeps its conjugation step and gets the reviews it had passed', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('jlpt.progress.v1')) return
    const skipped: Record<string, number> = {}
    for (const k of ['kana', 'topic:pronunciation', 'topic:sentence-basics', 'guide', 'vocab:37', 'vocab:1', 'vocab:2', 'vocab:3', 'vocab:4', 'vocab:5', 'grammar:1'])
      skipped[`N5:${k}`] = 1
    localStorage.setItem('jlpt.progress.v1', JSON.stringify({ version: 2, state: { done: { 'conj:N5': { at: 1, score: 90 } }, skipped } }))
    localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en' }, version: 1 }))
  })
  await page.goto('./#/path/N5')
  await openStages(page)
  for (const l of ['groups', 'masu', 'adj', 'te', 'nai', 'dict', 'ta']) await expect(page.getByTestId(`step-conjugation:${l}`)).toHaveAttribute('data-complete', 'true')
  // Review 1 came before the furthest step reached, review 2 after it.
  await expect(page.getByTestId('step-review:1')).toHaveAttribute('data-complete', 'true')
  await expect(page.getByTestId('step-review:2')).toHaveAttribute('data-complete', 'false')
})

test('phone, dark: the lesson page fits the screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await start(page)
  for (const l of ['groups', 'masu', 'adj', 'te', 'ta']) {
    await page.goto(`./#/level/N5/conjugation/${l}`)
    await expect(page.getByTestId('conj-lesson')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth), l).toBeLessThanOrEqual(375)
  }
})

test('N4: each verb form has its lesson right before the grammar that uses it, and the mock exam is last', async ({ page }) => {
  await start(page, 'zh-Hant')
  await page.goto('./#/path/N4')
  await openStages(page)
  // The whole path is on the page before it is read.
  await expect(page.getByTestId('step-mock')).toBeVisible()
  const keys = await page.locator('[data-testid^="step-"][data-complete]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.slice(5)))
  for (const [lesson, g] of [['potential', 1], ['volitional', 2], ['ba', 3], ['imperative', 4], ['passive', 8], ['causative', 9], ['causativePassive', 9]] as const) {
    const at = keys.indexOf(`conjugation:${lesson}`)
    expect(at, lesson).toBeGreaterThan(-1)
    expect(at, lesson).toBeLessThan(keys.indexOf(`grammar:${g}`))
  }
  expect(keys.slice(-2)).toEqual(['checkpoint', 'mock'])
  expect(keys.filter((k) => k.startsWith('review:'))).toHaveLength(12)
  await page.getByTestId('step-conjugation:passive').click()
  await expect(page.getByTestId('lesson-table')).toContainText('第Ⅰ類')
  await expect(page.getByTestId('lesson-examples').locator('li')).toHaveCount(4)
  await page.getByTestId('lesson-start').click()
  await expect(page.getByTestId('question')).toBeVisible()
})
