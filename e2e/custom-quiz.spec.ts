import { expect, test, type Page } from './test.ts'
import { choiceOnly, clearSources, expectCount, pick, unfold } from './builder.ts'

// Custom quiz (自訂測驗): build a quiz from any sources, take it in Practice or Test mode, see the score per source and
// type, retry the wrong ones, save it as a preset, and share a link that gives a friend exactly the same questions.
const start = (page: Page, lang: 'en' | 'zh-Hant') =>
  page.addInitScript((lang) => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang }, version: 1 }))
  }, lang)

/** The Japanese text of the question on the screen (the same in either language). */
const questionText = async (page: Page) => (await page.getByTestId('question').locator('[lang="ja"]').allInnerTexts()).join(' | ')

/** Answer every question of a practice quiz with the first option (keyboard), skipping the ones listed. */
async function answerPractice(page: Page, skip: number[] = []) {
  for (let i = 0; ; i++) {
    const done = page.getByTestId('quiz-results')
    const question = page.getByTestId('question')
    await expect(done.or(question)).toBeVisible()
    if (await done.isVisible()) return i
    if (skip.includes(i)) {
      await page.keyboard.press('s')
      await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'skipped')
      await page.getByTestId('next').click()
    } else {
      await page.keyboard.press('1')
      await expect(page.getByTestId('feedback')).toBeVisible()
      await page.keyboard.press('Enter')
    }
    await expect(question.or(done)).toBeVisible()
  }
}

test('build a quiz from Learn, take it with the keyboard, skip, see results per source and type, retry the wrong ones', { tag: '@live' }, async ({ page }) => {
  await start(page, 'en')
  await page.goto('./#/learn')
  await page.getByTestId('quiz-link').click()
  await expect(page.getByRole('heading', { name: 'Custom quiz' })).toBeVisible()

  // Quick clicks all count (each click adds to the latest selection, not to the one of the last render).
  await page.getByRole('radiogroup', { name: 'Level' }).getByRole('radio', { name: /^N5/ }).click()
  await clearSources(page)
  await page.evaluate(() => {
    for (const k of ['vocab:N5:7', 'vocab:N5:6', 'kanji:N5:1', 'vocab:N5:9']) document.querySelector<HTMLElement>(`[data-testid="src-${k}"]`)!.click()
  })
  await expect(page.getByTestId('quiz-summary')).toContainText('Vocabulary 6, 7, 9 · Kanji 1')

  await pick(page, ['vocab:N5:3', 'topic:N5:particles', 'grammar:N5:1'])
  await expect(page.getByTestId('quiz-summary')).toContainText('N5 · Vocabulary 3 · Grammar 1')
  await choiceOnly(page)
  await page.getByRole('radiogroup', { name: 'Number of questions' }).getByRole('radio', { name: '10', exact: true }).click()
  await expect(page.getByTestId('available')).toContainText('available in your selection')
  await expectCount(page, '10 questions')
  await page.getByTestId('quiz-start').click()

  // Practice mode: feedback after each question; S skips.
  await expect(page.getByTestId('skip')).toBeVisible()
  expect(await answerPractice(page, [1])).toBe(10)
  await expect(page.getByTestId('quiz-score')).toContainText('of 9 correct')
  await expect(page.getByTestId('quiz-score')).toContainText('1 skipped')
  // Three sources, spread evenly: 4 + 3 + 3.
  const rows = page.getByTestId('by-source').locator('li')
  await expect(rows).toHaveCount(3)
  const totals = (await rows.allInnerTexts()).map((t) => Number(t.match(/\d+\/(\d+)/)![1])).sort()
  // (4 + 3 + 3, without the one that was skipped.)
  expect(totals.reduce((a, b) => a + b, 0)).toBe(9)
  expect(Math.max(...totals) - Math.min(...totals)).toBeLessThanOrEqual(2)
  await expect(page.getByTestId('by-type').locator('li').first()).toBeVisible()

  // Retry the wrong (and skipped) ones: only those questions again.
  const retry = page.getByTestId('quiz-retry-wrong')
  await expect(retry).toBeVisible()
  const n = Number((await retry.innerText()).match(/\((\d+)\)/)![1])
  expect(n).toBeGreaterThanOrEqual(1)
  await retry.click()
  expect(await answerPractice(page)).toBe(n)
  await expect(page.getByRole('heading', { name: 'Retry results' })).toBeVisible()

  // The quiz is in Recent quizzes, with its score.
  await page.goto('./#/quiz')
  await expect(page.getByTestId('recent')).toContainText('of 10 correct')
})

test('Test mode from a level page: timer, no answers until the end, wrong answers go to Mistakes', { tag: '@live' }, async ({ page }) => {
  await start(page, 'en')
  await page.goto('./#/level/N5')
  await page.getByTestId('level-quiz-link').click()
  await expect(page).toHaveURL(/#\/quiz\?level=N5/)
  await pick(page, ['grammar:N5:2', 'vocab:N5:4'])
  await page.getByRole('radiogroup', { name: 'Mode' }).getByRole('radio', { name: 'Test' }).click()
  // Typed answers can be in a test too (checked at the end); this script answers by choice only.
  await unfold(page, 'quiz-types')
  await expect(page.getByTestId('type-typedReading')).toBeEnabled()
  await expect(page.getByText('Typed or tapped: checked at the end with the rest.').first()).toBeVisible()
  await choiceOnly(page)
  await page.getByRole('radiogroup', { name: 'Number of questions' }).getByRole('radio', { name: 'Custom' }).click()
  await page.getByTestId('count-input').fill('6')
  await page.getByRole('radiogroup', { name: 'Timer' }).getByRole('radio', { name: 'Whole quiz', exact: true }).click()
  await page.getByTestId('minutes-input').fill('5')
  await page.getByTestId('quiz-start').click()

  await expect(page.getByRole('timer')).toHaveText(/^[45]:\d\d$/)
  for (let i = 0; i < 6; i++) {
    await page.getByTestId('option-1').click()
    await expect(page.getByTestId('feedback')).toHaveCount(0)
    if (i < 5) await page.getByTestId('test-next').click()
  }
  await page.getByTestId('finish').click()
  await expect(page.getByTestId('quiz-score')).toContainText('of 6 correct')
  // Every question again, with the right answer.
  await page.getByText('Review every question').click()
  await expect(page.locator('details[open] [data-testid="option-0"]').first()).toBeVisible()
  const correct = Number((await page.getByTestId('quiz-score').innerText()).match(/^(\d+)/)![1])
  if (correct < 6) {
    await page.goto('./#/mistakes')
    await expect(page.getByTestId('mistakes-list')).toBeVisible()
  }
})

test('a shared link gives a friend the same questions; presets are saved; the quiz runs offline once loaded', { tag: '@live' }, async ({ page, browser }) => {
  await start(page, 'en')
  await page.goto('./#/quiz?level=N4')
  await pick(page, ['vocab:N4:3', 'kanji:N4:2', 'conj:N4:passive', 'reading:N5:short'])
  await choiceOnly(page)
  await page.getByRole('radiogroup', { name: 'Mode' }).getByRole('radio', { name: 'Test' }).click()

  // Save it as a preset.
  await unfold(page, 'quiz-keep')
  await page.getByTestId('preset-name').fill('Weekend mix')
  await page.getByTestId('preset-save').click()

  await page.getByTestId('quiz-share').click()
  const link = await page.getByTestId('share-link').inputValue()
  expect(link).toMatch(/#\/quiz\/take\/\d+\?src=/)
  expect(link).toContain('fp=')

  // The sharer takes it.
  await page.getByTestId('quiz-start').click()
  await expect(page.getByTestId('test')).toBeVisible()
  const mine = await questionText(page)
  await page.getByTestId('test-next').click()
  const mineSecond = await questionText(page)

  // A friend opens the link on another device (fresh storage), in Chinese.
  const friend = await browser.newContext({ locale: 'zh-TW', serviceWorkers: 'block' })
  const other = await friend.newPage()
  await other.addInitScript(() => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant' }, version: 1 })))
  await other.goto(link)
  await expect(other.getByRole('heading', { name: '朋友分享的測驗' })).toBeVisible()
  await expect(other.getByTestId('quiz-differs')).toHaveCount(0)
  await other.getByTestId('quiz-begin').click()
  expect(await questionText(other)).toBe(mine)
  await other.getByTestId('test-next').click()
  expect(await questionText(other)).toBe(mineSecond)
  await friend.close()

  // A link that was changed by hand is refused, not half-run.
  await page.goto('./#/quiz/take/12?src=vocab:N9:1&types=meaning&n=10&seed=12')
  await expect(page.getByTestId('quiz-bad-link')).toBeVisible()

  // The preset is listed and starts a quiz; once the quiz has loaded it runs without a connection.
  await page.goto('./#/quiz')
  await expect(page.getByTestId('presets')).toContainText('Weekend mix')
  await page.getByTestId('preset-start').click()
  await expect(page.getByTestId('test')).toBeVisible()
  await page.context().setOffline(true)
  await page.getByTestId('option-0').click()
  // Finish early: the test asks before ending with questions unanswered.
  page.once('dialog', (d) => d.accept())
  await page.getByTestId('test-list').click()
  await page.getByTestId('finish-early').click()
  await expect(page.getByTestId('quiz-results')).toBeVisible()
  await expect(page.getByTestId('quiz-score')).toContainText('skipped')
  await page.context().setOffline(false)
})

test('a link shared from the results carries the score: the friend sees it first and how they compare at the end', async ({ page, browser }) => {
  await start(page, 'en')
  await page.goto('./#/quiz/take/7?src=vocab:N5:2&types=meaning&n=5&order=mixed&mode=practice&seed=7')
  await page.getByTestId('quiz-begin').click()
  await answerPractice(page)
  const mine = Number((await page.getByTestId('quiz-score').innerText()).match(/^(\d+)/)![1])
  // Shared from the builder or before taking it, a link has no score.
  await expect(page.getByTestId('quiz-vs-result')).toHaveCount(0)
  await page.getByTestId('result-share').click()
  await expect(page.getByTestId('share-panel')).toContainText(`You got ${mine} of 5`)
  const link = await page.getByTestId('share-link').inputValue()
  expect(link).toContain(`vs=${mine}-5`)

  const friend = await browser.newContext({ serviceWorkers: 'block' })
  const other = await friend.newPage()
  await other.addInitScript(() => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant' }, version: 1 })))
  await other.goto(link)
  await expect(other.getByTestId('quiz-vs')).toHaveText(`朋友答對 ${mine} 題，共 5 題。你能超越嗎？`)
  await other.getByTestId('quiz-begin').click()
  // The friend skips the first question, so they score at most 4.
  await answerPractice(other, [0])
  const theirs = Number((await other.getByTestId('quiz-score').innerText()).match(/(\d+)/)![1])
  const verdict = theirs / 4 > mine / 5 ? 'ahead' : theirs / 4 === mine / 5 ? 'tie' : 'behind'
  await expect(other.getByTestId('quiz-vs-result')).toHaveAttribute('data-verdict', verdict)
  // (Four answers are too few for a percentage.)
  await expect(other.getByTestId('quiz-vs-result')).toContainText(`朋友 ${mine * 20}% ‧ 你 ${theirs}/4`)
  // Their own share link carries their score, not the first one.
  await other.getByTestId('result-share').click()
  expect(await other.getByTestId('share-link').inputValue()).toContain(`vs=${theirs}-4`)
  await friend.close()
})

test('the builder and results fit a 375 px phone, in dark mode too, and Start is always in sight', async ({ page }) => {
  await start(page, 'zh-Hant')
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.addInitScript(() => {
    const raw = localStorage.getItem('jlpt.settings.v1')
    const saved = raw ? JSON.parse(raw) : { state: {}, version: 1 }
    saved.state.theme = 'dark'
    localStorage.setItem('jlpt.settings.v1', JSON.stringify(saved))
  })
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('./#/quiz?level=N5')
  await expect(page.locator('html')).toHaveClass(/dark/)
  await pick(page, ['vocab:N5:2', 'topic:N5:sentence-basics'])
  const noSideways = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
  await noSideways()
  await choiceOnly(page)
  await page.getByRole('radiogroup', { name: '題數' }).getByRole('radio', { name: '10', exact: true }).click()
  await page.getByTestId('quiz-start').click()
  await answerPractice(page)
  await expect(page.getByTestId('quiz-results')).toBeVisible()
  await expect(page.getByTestId('quiz-score')).toContainText('共 10 題')
  await noSideways()

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('./#/quiz?level=N5')
  await pick(page, ['vocab:N5:2'])
  // With a long list open too, what will be asked and Start stay on the screen.
  await expect(page.getByTestId('src-vocab:N5:30')).toBeAttached()
  await expect(page.getByTestId('quiz-start')).toBeInViewport({ ratio: 1 })
  await expect(page.getByTestId('quiz-summary')).toBeInViewport({ ratio: 1 })
})

// The page proposes lessons so that a quiz can be started at once (the first word lessons, or the last ones finished). Who
// chose something else got both: "all of N4" was N5 words 1–5 and all of N4.
test.describe('the lessons proposed at first', () => {
  const PROPOSED = [1, 2, 3, 4, 5].map((n) => `vocab:N5:${n}`)
  const level = (page: Page, l: string) => page.getByRole('radiogroup', { name: 'Level' }).getByRole('radio', { name: l, exact: true }).click()
  /** The lessons ticked, from the draft that is kept for a reload: over all levels and in order. */
  const chosen = (page: Page) => page.evaluate(() => (JSON.parse(sessionStorage.getItem('jlpt.resume:/quiz:draft') ?? '{}') as { sources?: string[] }).sources)
  const tick = async (page: Page, key: string) => {
    const [kind, l] = key.split(':')
    await level(page, l)
    await unfold(page, `group-${kind}`)
    await page.getByTestId(`src-${key}`).click()
  }
  const summary = (page: Page) => page.getByTestId('quiz-summary')
  const open = async (page: Page, route = 'quiz') => {
    await start(page, 'en')
    await page.goto(`./#/${route}`)
    await expect(page.getByTestId('quiz-start')).toBeEnabled()
  }

  test('“All of N4” is all of N4 and nothing else; what is chosen after that is added', { tag: '@live' }, async ({ page }) => {
    await open(page)
    await expect(summary(page)).toContainText('N5')
    expect(await chosen(page)).toEqual(PROPOSED)
    await level(page, 'N4')
    // (To look at another level is not to choose.)
    expect(await chosen(page)).toEqual(PROPOSED)
    await page.getByTestId('quick-level').click()
    await expect(summary(page)).toContainText('All of N4')
    await expect(summary(page)).not.toContainText('N5')
    expect((await chosen(page))!.filter((k) => !k.includes(':N4:'))).toEqual([])
    // Mixed on purpose.
    await tick(page, 'vocab:N5:2')
    await tick(page, 'grammar:N3:1')
    const all = (await chosen(page))!
    expect(all.filter((k) => !k.includes(':N4:'))).toEqual(['vocab:N5:2', 'grammar:N3:1'])
    expect(all.length).toBeGreaterThan(50)
    await expect(page.getByTestId('quiz-start')).toBeEnabled()
  })

  test('one lesson, or all of a kind, takes their place as well, also after the size, the mode and a reload', async ({ page }) => {
    await open(page)
    await page.getByRole('radiogroup', { name: 'Number of questions' }).getByRole('radio', { name: '10', exact: true }).click()
    await page.getByRole('radiogroup', { name: 'Mode' }).getByRole('radio', { name: 'Test' }).click()
    await page.reload()
    await expect(page.getByTestId('quiz-start')).toBeEnabled()
    await tick(page, 'vocab:N5:7')
    expect(await chosen(page)).toEqual(['vocab:N5:7'])
    await expectCount(page, '10 questions')
    await expect(page.getByTestId('src-vocab:N5:1').getByRole('checkbox')).not.toBeChecked()
    // Chosen by the learner now: a reload keeps it, and the next one is added.
    await page.reload()
    await tick(page, 'vocab:N5:8')
    expect(await chosen(page)).toEqual(['vocab:N5:7', 'vocab:N5:8'])

    // Left and opened again: proposed anew.
    await page.goto('./#/')
    await page.goto('./#/quiz?level=N4')
    await expect(page.getByTestId('quiz-start')).toBeEnabled()
    expect(await chosen(page)).toEqual(PROPOSED.map((k) => k.replace('N5', 'N4')))
    await unfold(page, 'group-grammar')
    await page.getByTestId('group-grammar').getByRole('button', { name: /^Select all/ }).click()
    const all = (await chosen(page))!
    expect(all.length).toBeGreaterThan(10)
    expect(all.every((k) => k.startsWith('grammar:N4:'))).toBe(true)
  })

  test('two quick choices are both kept', async ({ page }) => {
    await open(page)
    await unfold(page, 'group-kanji')
    await page.evaluate(() => {
      for (const id of ['src-kanji:N5:1', 'src-kanji:N5:2']) document.querySelector<HTMLElement>(`[data-testid="${id}"] input`)!.click()
    })
    expect(await chosen(page)).toEqual(['kanji:N5:1', 'kanji:N5:2'])
  })

  test('a learner who took one of them out keeps the others', async ({ page }) => {
    await open(page)
    await tick(page, 'vocab:N5:3')
    const left = PROPOSED.filter((k) => k !== 'vocab:N5:3')
    expect(await chosen(page)).toEqual(left)
    await tick(page, 'vocab:N4:1')
    expect(await chosen(page)).toEqual([...left, 'vocab:N4:1'])
  })

  test('the last lessons finished give way too', async ({ page }) => {
    const { default: words } = await import('../src/data/vocab/n5.json', { with: { type: 'json' } })
    const ids = (words as { id: string; lesson: number }[]).filter((v) => v.lesson === 1).map((v) => v.id)
    await page.addInitScript(
      (cards) => localStorage.setItem('jlpt.progress.v1', JSON.stringify({ state: { cards, unlocked: ['N5'] }, version: 6 })),
      Object.fromEntries(ids.map((id) => [id, { ef: 2.5, iv: 1, reps: 1, due: 30_000, lapses: 0 }])),
    )
    await open(page)
    expect(await chosen(page)).toEqual(['vocab:N5:1'])
    await level(page, 'N4')
    await page.getByTestId('quick-level').click()
    expect((await chosen(page))!.filter((k) => !k.includes(':N4:'))).toEqual([])
  })

  test('a shared link, a saved quiz and a recent one are kept when something is added', async ({ page }) => {
    await start(page, 'en')
    // From a link: "Change it".
    await page.goto('./#/quiz/take/12?src=vocab:N5:1,vocab:N5:2&types=meaning&n=10&order=mixed&mode=practice&v=3&rd=other&seed=12')
    await page.getByRole('link', { name: 'Change it' }).click()
    await expect(page.getByTestId('quiz-start')).toBeEnabled()
    await tick(page, 'vocab:N4:1')
    expect(await chosen(page)).toEqual(['vocab:N5:1', 'vocab:N5:2', 'vocab:N4:1'])
    await unfold(page, 'quiz-keep')
    await page.getByTestId('preset-name').fill('Mine')
    await page.getByTestId('preset-save').click()
    await expect(page.getByTestId('presets')).toContainText('Mine')

    // The saved quiz, opened over lessons that were only proposed.
    await page.goto('./#/')
    await page.goto('./#/quiz')
    await expect(page.getByTestId('quiz-start')).toBeEnabled()
    expect(await chosen(page)).toEqual(PROPOSED)
    const row = page.getByTestId('presets').getByRole('listitem')
    await row.getByRole('button', { name: /Mine/ }).click()
    await page.getByRole('button', { name: 'Edit', exact: true }).click()
    expect(await chosen(page)).toEqual(['vocab:N5:1', 'vocab:N5:2', 'vocab:N4:1'])
    await tick(page, 'kanji:N3:1')
    expect(await chosen(page)).toEqual(['vocab:N5:1', 'vocab:N5:2', 'vocab:N4:1', 'kanji:N3:1'])
  })

  test('that they were proposed is not part of the quiz: its link and the saved quiz do not have it', async ({ page }) => {
    await open(page)
    await unfold(page, 'quiz-keep')
    await page.getByTestId('preset-name').fill('As proposed')
    await page.getByTestId('preset-save').click()
    const saved = await page.evaluate(() => Object.values(localStorage).filter((x) => x.includes('As proposed')).join())
    expect(saved).toContain('vocab:N5:5')
    expect(saved).not.toContain('proposed":')
    await page.getByTestId('quiz-share').click()
    expect(await page.getByTestId('share-link').inputValue()).not.toContain('proposed')
  })
})
