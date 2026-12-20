import { expect, test, type Page } from '@playwright/test'

// Custom quizzes of any size: 500, all, a number typed by hand, or endless; saved after every answer and picked up
// from Home; a clock for each question or for the whole test; long results shown a page at a time; and a link that
// gives a friend the same questions however many there are.
const start = (page: Page, lang: 'en' | 'zh-Hant' = 'en') =>
  page.addInitScript((lang) => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang, reader: 'other' }, version: 1 }))
  }, lang)

/** Types answered by one key press, without a voice. */
const CHOICE = 'meaning,kanjiReading,kanjiWriting,context,grammarFill,order,pattern,kanji,topic,conjChoice'
const link = (src: string, n: number | string, more = '', seed = 7) => `./#/quiz/take/${seed}?src=${src}&types=${CHOICE}&n=${n}&order=mixed&mode=practice&v=2&rd=other&seed=${seed}${more}`

const question = (page: Page) => page.getByTestId('question')
/** What is asked and how. (Some prompts are in the learner's language: compare only within one.) */
const asked = async (page: Page) => `${await question(page).getAttribute('data-items')}|${(await question(page).locator('[lang="ja"]').allInnerTexts()).join('|')}`

/** Answer `n` questions of a practice quiz with the keyboard. */
async function answer(page: Page, n: number): Promise<string[]> {
  const seen: string[] = []
  for (let i = 0; i < n; i++) {
    await expect(question(page)).toBeVisible()
    await expect(page.getByTestId('feedback')).toHaveCount(0)
    seen.push((await question(page).getAttribute('data-items'))!)
    await page.keyboard.press('1')
    await expect(page.getByTestId('feedback')).toBeVisible()
    await page.getByTestId('next').click()
  }
  return seen
}

async function chooseLevels(page: Page, levels: string[]) {
  for (const level of levels) {
    await page.getByRole('radiogroup', { name: 'Level' }).getByRole('radio', { name: new RegExp(`^${level}`) }).click()
    await page.getByTestId('quick-level').click()
  }
}
const availableNow = async (page: Page) => {
  await expect(page.getByTestId('available')).toContainText('available')
  return Number((await page.getByTestId('available').innerText()).match(/\d+/)![0])
}

test('the size can be 500, all, or any number up to what the sources have', async ({ page }) => {
  await start(page)
  await page.goto('./#/quiz')
  await chooseLevels(page, ['N5', 'N4'])
  const all = await availableNow(page)
  expect(all).toBeGreaterThan(5000)
  const sizes = page.getByRole('radiogroup', { name: 'Number of questions' })
  expect(await sizes.getByRole('radio').allInnerTexts()).toEqual(['10', '20', '50', '100', '200', '500', 'All', 'Custom'])
  await sizes.getByRole('radio', { name: '500' }).click()
  await expect(page.getByTestId('quiz-start')).toHaveText('Start: 500 questions')
  await sizes.getByRole('radio', { name: 'All' }).click()
  await expect(page.getByTestId('quiz-start')).toHaveText(`Start: ${all} questions`)
  await sizes.getByRole('radio', { name: 'Custom' }).click()
  const box = page.getByTestId('count-input')
  await box.fill('1234')
  await expect(page.getByTestId('quiz-start')).toHaveText('Start: 1234 questions')
  // No more than there are; and the box can be emptied while typing.
  await box.fill('99999')
  await expect(box).toHaveValue(String(all))
  await box.fill('')
  await expect(box).toHaveValue('')
  await box.pressSequentially('75')
  await expect(page.getByTestId('quiz-start')).toHaveText('Start: 75 questions')
})

test('a quiz of 1,000 questions starts within a second', async ({ page }) => {
  await start(page)
  await page.goto('./#/quiz')
  await chooseLevels(page, ['N5', 'N4'])
  await page.getByRole('radiogroup', { name: 'Number of questions' }).getByRole('radio', { name: 'Custom' }).click()
  await page.getByTestId('count-input').fill('1000')
  await expect(page.getByTestId('quiz-start')).toHaveText('Start: 1000 questions')
  // Timed in the page, from the click to the first question on the screen.
  const timeTo = (click: string) =>
    page.evaluate(
      (click) =>
        new Promise<number>((resolve) => {
          const from = performance.now()
          const look = () => (document.querySelector('[data-testid="question"]') ? resolve(performance.now() - from) : requestAnimationFrame(look))
          document.querySelector<HTMLElement>(`[data-testid="${click}"]`)!.click()
          look()
        }),
      click,
    )
  const started = await timeTo('quiz-start')
  await expect(page.getByText('1 / 1000').first()).toBeVisible()
  expect(started).toBeLessThan(1000)

  // Opened again after a reload, from Home: the lessons are loaded again too.
  // (Any type of question can come first, also a typed one: skip them.)
  for (const n of [2, 3]) {
    await page.getByRole('button', { name: 'Skip' }).click()
    await expect(page.getByText(`${n} / 1000`).first()).toBeVisible()
  }
  // Other tests running at the same time can only make it slower, so the best of three counts.
  let resumed = Infinity
  for (let k = 0; k < 3 && resumed >= 1000; k++) {
    await page.goto('./#/')
    await page.reload()
    await expect(page.getByTestId('resume-quiz')).toBeVisible()
    resumed = Math.min(resumed, await timeTo('resume-quiz'))
    await expect(page.getByText('3 / 1000').first()).toBeVisible()
  }
  test.info().annotations.push({ type: 'time', description: `start ${Math.round(started)} ms, resume after a reload ${Math.round(resumed)} ms` })
  expect(resumed).toBeLessThan(1000)
})

test('a quiz is saved after every answer: a reload goes on, and Home offers to resume it', { tag: '@live' }, async ({ page }) => {
  await start(page)
  await page.goto(link('vocab:N5:3-4,grammar:N5:2', 40))
  await page.getByTestId('quiz-begin').click()
  const first = await answer(page, 3)

  // Reload on the fourth question: the same question, and the answers are still there.
  const fourth = await asked(page)
  await page.reload()
  // The link was opened without Start: it says how far it is.
  await expect(page.getByTestId('quiz-left')).toContainText('3 of 40 answered')
  await page.getByTestId('quiz-resume').click()
  await expect(page.getByText('4 / 40').first()).toBeVisible()
  expect(await asked(page)).toBe(fourth)

  // An answer counts as soon as it is given, also when the page closes before Next.
  await page.keyboard.press('1')
  await expect(page.getByTestId('feedback')).toBeVisible()

  // Leaving asks nothing, because nothing is lost.
  page.on('dialog', () => {
    throw new Error('leaving a saved quiz must not ask')
  })
  await page.getByRole('link', { name: 'Save and leave' }).click()
  await expect(page.getByTestId('unfinished')).toContainText('4 of 40 answered')
  await page.goto('./#/')
  const card = page.getByTestId('resume-card')
  await expect(card.getByRole('heading', { name: 'Resume quiz' })).toBeVisible()
  await expect(card.getByTestId('resume-progress')).toHaveText('4 of 40 answered')
  await page.getByTestId('resume-quiz').click()
  await expect(page.getByText('5 / 40').first()).toBeVisible()
  // A reload after Resume goes straight on.
  await page.reload()
  await expect(page.getByText('5 / 40').first()).toBeVisible()
  expect(first).not.toContain(await question(page).getAttribute('data-items'))

  // Skip to the end: the results count every answer, from before and after.
  for (let i = 5; i <= 40; i++) {
    await expect(page.getByText(`${i} / 40`).first()).toBeVisible()
    await page.keyboard.press('s')
  }
  await expect(page.getByTestId('quiz-score')).toContainText('of 40 correct')
  await expect(page.getByTestId('quiz-score')).toContainText('36 skipped')
  await page.goto('./#/')
  await expect(page.getByTestId('home.levels').or(page.getByTestId('level-N5'))).toBeVisible()
  await expect(card).toHaveCount(0)
})

test('an unfinished quiz can be given up, and starting it over replaces it', async ({ page }) => {
  await start(page, 'zh-Hant')
  const url = link('vocab:N5:5', 10)
  await page.goto(url)
  await page.getByTestId('quiz-begin').click()
  await answer(page, 2)
  await page.goto('./#/')
  await expect(page.getByTestId('resume-card')).toContainText('繼續測驗')
  await expect(page.getByTestId('resume-progress')).toHaveText('已作答 2 / 10 題')
  // Over again: one entry for this quiz, not two.
  await page.goto(url)
  await page.getByTestId('quiz-begin').click()
  await answer(page, 1)
  await page.goto('./#/quiz')
  await expect(page.getByTestId('unfinished-quiz')).toHaveCount(1)
  await expect(page.getByTestId('resume-progress')).toHaveText('已作答 1 / 10 題')
  page.once('dialog', (d) => d.accept())
  await page.getByTestId('discard-quiz').click()
  await expect(page.getByTestId('unfinished')).toHaveCount(0)
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('jlpt.quizRun:')))).toEqual([])
})

test('the wrong ones asked again can be left and resumed too, and a quiz left at its last answer shows its results', async ({ page }) => {
  await start(page)
  await page.goto(link('vocab:N5:3-4', 14))
  await page.getByTestId('quiz-begin').click()
  // Always the first option: right now and then, so only some come again.
  const wrong: string[] = []
  for (let i = 1; i <= 14; i++) {
    await expect(page.getByText(`${i} / 14`).first()).toBeVisible()
    const item = (await question(page).getAttribute('data-items'))!
    await page.keyboard.press('1')
    if ((await page.getByTestId('feedback').getAttribute('data-correct')) === 'false') wrong.push(item)
    await page.getByTestId('next').click()
  }
  const n = wrong.length
  expect(n).toBeGreaterThan(1)
  expect(n).toBeLessThan(14)
  await page.getByTestId('quiz-retry-wrong').click()
  // Answer all but the last, then leave.
  const again = await answer(page, n - 1)
  expect(again.every((id) => wrong.includes(id))).toBe(true)
  await page.goto('./#/')
  await expect(page.getByTestId('resume-card')).toContainText('Wrong ones')
  await expect(page.getByTestId('resume-progress')).toHaveText(`${n - 1} of ${n} answered`)
  await page.getByTestId('resume-quiz').click()
  await expect(page.getByText(`${n} / ${n}`).first()).toBeVisible()
  const last = (await question(page).getAttribute('data-items'))!
  expect(new Set([...again, last])).toEqual(new Set(wrong))

  // The last answer is given, and the page is closed before the results.
  await page.keyboard.press('1')
  await expect(page.getByTestId('feedback')).toBeVisible()
  await page.goto('./#/')
  await expect(page.getByTestId('resume-quiz')).toHaveText('See results')
  await page.getByTestId('resume-quiz').click()
  await expect(page.getByTestId('quiz-score')).toContainText(`of ${n} correct`)
})

test('New questions are made the new way and for the learner, also from an old link or a friend with the other profile', async ({ page }) => {
  await start(page)
  // `v` and `rd` are missing in links from before the long quizzes; a friend's link has the friend's profile.
  for (const url of [link('vocab:N5:3', 1).replace('&v=2&rd=other', ''), link('vocab:N5:3', 1).replace('rd=other', 'rd=chinese')]) {
    await page.goto(url)
    await page.getByTestId('quiz-begin').click()
    await answer(page, 1)
    await page.getByTestId('quiz-new').click()
    await expect(question(page)).toBeVisible()
    expect(page.url()).toContain('v=2')
    expect(page.url()).toContain('rd=other')
  }
})

test('endless mode: no repeats until everything was asked, then on until Stop, and the results', { tag: '@live' }, async ({ page }) => {
  await start(page)
  await page.goto('./#/quiz?level=N5')
  await page.getByTestId('src-grammar:N5:1').click()
  for (const box of await page.getByTestId('types-other').getByRole('checkbox').all()) await box.uncheck()
  const all = await availableNow(page)
  await page.getByTestId('endless').check()
  // It takes the place of the number of questions, and is only for Practice.
  await expect(page.getByRole('radiogroup', { name: 'Number of questions' })).toHaveCount(0)
  await page.getByRole('radiogroup', { name: 'Mode' }).getByRole('radio', { name: 'Test' }).click()
  await expect(page.getByTestId('endless')).toHaveCount(0)
  await expect(page.getByRole('radiogroup', { name: 'Number of questions' })).toBeVisible()
  await page.getByRole('radiogroup', { name: 'Mode' }).getByRole('radio', { name: 'Practice' }).click()
  await page.getByTestId('endless').check()
  await expect(page.getByTestId('quiz-start')).toHaveText('Start endless mode')
  await page.getByTestId('quiz-start').click()

  await expect(page.getByTestId('quiz-stop')).toHaveCount(0)
  const seen = await answer(page, all + 2)
  expect(new Set(seen.slice(0, all)).size).toBe(all)
  expect(new Set(seen).size).toBe(all)
  await expect(page.getByText(`Question ${all + 3}`).first()).toBeVisible()
  // It can be left and resumed like any quiz.
  await page.reload()
  await expect(page.getByText(`Question ${all + 3}`).first()).toBeVisible()
  await page.getByTestId('quiz-stop').click()
  await expect(page.getByTestId('quiz-score')).toContainText(`of ${all + 2} correct`)
  await page.goto('./#/')
  await expect(page.getByTestId('level-N5')).toBeVisible()
  await expect(page.getByTestId('resume-card')).toHaveCount(0)
})

test('a link to 1,000 questions gives a friend with the other reader profile the same ones', { tag: '@live' }, async ({ page, browser }) => {
  await start(page)
  await page.goto('./#/quiz')
  await chooseLevels(page, ['N5', 'N4'])
  await page.getByRole('radiogroup', { name: 'Number of questions' }).getByRole('radio', { name: 'Custom' }).click()
  await page.getByTestId('count-input').fill('1000')
  await page.getByRole('radiogroup', { name: 'Mode' }).getByRole('radio', { name: 'Test' }).click()
  await page.getByTestId('quiz-share').click()
  const url = await page.getByTestId('share-link').inputValue()
  // Short enough to send, although it names every lesson of two levels.
  expect(url.length).toBeLessThan(3000)

  const look = async (p: Page) => {
    const out = [await asked(p)]
    await p.getByTestId('test-next').click()
    out.push(await asked(p))
    // The numbers are shown a part at a time: the last part, and the last question.
    const pager = p.getByTestId('numbers-pager')
    await expect(pager).toContainText('1–50')
    for (let k = 0; k < 19; k++) await pager.getByRole('button').last().click()
    await expect(pager).toContainText('951–1000')
    await p.getByRole('button', { name: /1000/ }).last().click()
    out.push(await asked(p))
    return out
  }
  await page.getByTestId('quiz-start').click()
  const mine = await look(page)

  const friend = await browser.newContext({ serviceWorkers: 'block' })
  const other = await friend.newPage()
  await other.addInitScript(() => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en', reader: 'chinese' }, version: 1 })))
  await other.goto(url)
  await expect(other.getByTestId('quiz-about')).toContainText('1000 questions')
  await expect(other.getByTestId('quiz-differs')).toHaveCount(0)
  await other.getByTestId('quiz-begin').click()
  expect(await look(other)).toEqual(mine)
  await friend.close()
})

test('a long test: the suggested time grows with the questions, and the review is shown a page at a time', async ({ page }) => {
  await start(page)
  await page.goto('./#/quiz')
  await chooseLevels(page, ['N5', 'N4'])
  await page.getByRole('radiogroup', { name: 'Mode' }).getByRole('radio', { name: 'Test' }).click()
  await page.getByRole('radiogroup', { name: 'Timer' }).getByRole('radio', { name: 'Whole quiz' }).click()
  const minutes = page.getByTestId('minutes-input')
  const sizes = page.getByRole('radiogroup', { name: 'Number of questions' })
  const suggested: number[] = []
  for (const n of ['10', '100', '500']) {
    await sizes.getByRole('radio', { name: n, exact: true }).click()
    await expect(page.getByTestId('timer-suggested')).toContainText(`for ${n} questions`)
    suggested.push(Number(await minutes.inputValue()))
  }
  expect(suggested[1]).toBeGreaterThan(5 * suggested[0])
  expect(suggested[2]).toBeGreaterThan(4 * suggested[1])
  // A time set by hand stays when the size changes; the suggestion can be taken again.
  await minutes.fill('7')
  await sizes.getByRole('radio', { name: '100', exact: true }).click()
  await expect(minutes).toHaveValue('7')
  await page.getByTestId('timer-use').click()
  await expect(minutes).toHaveValue(String(suggested[1]))

  await page.getByTestId('quiz-start').click()
  await expect(page.getByTestId('test')).toBeVisible()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Finish test' }).last().click()
  await expect(page.getByTestId('quiz-score')).toContainText('0 of 100 correct')
  await page.getByText('Review every question').click()
  const items = page.getByTestId('review-item')
  await expect(items).toHaveCount(25)
  const pager = page.getByTestId('review-pager')
  await expect(pager).toContainText('1–25 of 100')
  for (let k = 0; k < 3; k++) await pager.getByRole('button').last().click()
  await expect(pager).toContainText('76–100 of 100')
  await expect(items.last()).toContainText('Question 100 of 100')
  await expect(pager.getByRole('button').last()).toBeDisabled()
  // The score by source, too.
  await expect(page.getByTestId('by-source').locator('li')).toHaveCount(25)
  await expect(page.getByTestId('sources-pager')).toBeVisible()
})

test('a clock for the whole test stops while the test is left, and goes on after', async ({ page }) => {
  await page.clock.install()
  await start(page)
  await page.goto(link('vocab:N5:3-4', 20, '&min=10').replace('mode=practice', 'mode=test'))
  await page.getByTestId('quiz-begin').click()
  await page.getByTestId('option-1').click()
  await page.getByTestId('test-next').click()
  const second = await asked(page)
  await page.clock.runFor(60_000)
  await expect(page.getByRole('timer')).toHaveText(/^(8:5\d|9:00)$/)
  await page.getByRole('button', { name: 'Save and leave' }).click()
  await expect(page.getByTestId('unfinished')).toContainText('1 of 20 answered')
  await page.clock.runFor(300_000)
  await page.getByTestId('resume-quiz').click()
  expect(await asked(page)).toBe(second)
  await expect(page.getByRole('timer')).toHaveText(/^(8:[45]\d|9:00)$/)
  await page.getByRole('button', { name: 'Previous' }).click()
  await expect(page.getByTestId('option-1')).toHaveAttribute('aria-pressed', 'true')
})

test('a clock for each question goes on to the next one when the time is up, and hands the test in at the end', async ({ page }) => {
  await page.clock.install()
  await start(page)
  await page.goto(link('vocab:N5:3-4', 3, '&sec=20').replace('mode=practice', 'mode=test'))
  await expect(page.getByTestId('quiz-about')).toContainText('20 s per question')
  await page.getByTestId('quiz-begin').click()
  await expect(page.getByRole('timer')).toHaveText(/^0:(20|19)$/)
  // No going back: no Previous and no list of numbers.
  await expect(page.getByRole('button', { name: 'Previous' })).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'Sections' })).toHaveCount(0)
  await page.getByTestId('option-0').click()
  await page.clock.runFor(8000)
  await page.getByTestId('test-next').click()
  // The next question gets the full time, then time runs out on it.
  await expect(page.getByRole('timer')).toHaveText(/^0:(20|19)$/)
  await expect(page.getByText('Question 2 of 3').first()).toBeVisible()
  await page.clock.runFor(21_000)
  await expect(page.getByText('Question 3 of 3').first()).toBeVisible()
  await page.clock.runFor(21_000)
  await expect(page.getByTestId('quiz-score')).toContainText('of 3 correct')
  await expect(page.getByTestId('quiz-score')).toContainText('2 skipped')
})
