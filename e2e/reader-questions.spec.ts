import { expect, test, type Page } from './test.ts'
import { pick, unfold } from './builder.ts'

// Questions worth asking a reader of Chinese (src/lib/readerRules.ts), the small pool of verbs, and quizzes from
// before that still hold questions which are not asked any more.
const start = (page: Page, reader: 'chinese' | 'other') =>
  page.addInitScript((reader) => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en', reader }, version: 1 }))
  }, reader)
const question = (page: Page) => page.getByTestId('question')
const available = async (page: Page) => {
  await expect(page.getByTestId('available')).toContainText('available')
  return Number((await page.getByTestId('available').innerText()).replaceAll(',', '').match(/\d+/)![0])
}

test('conjugation asks a few verbs of each kind; "all verbs" brings the rest @live', async ({ page }) => {
  await start(page, 'other')
  await page.goto('./#/quiz?level=N4')
  await pick(page, ['conj:N4:te'])
  await unfold(page, 'quiz-types')
  const box = page.getByTestId('all-verbs')
  await expect(box).not.toBeChecked()
  const few = await available(page)
  expect(few).toBeGreaterThan(20)
  expect(few).toBeLessThan(60)
  await box.check()
  await expect.poll(() => available(page)).toBeGreaterThan(few * 5)
  await box.uncheck()
  await expect.poll(() => available(page)).toBe(few)
})

test('the speed round of a reader of Chinese asks readings, never with the reading shown @live', async ({ page }) => {
  await start(page, 'chinese')
  await page.goto('./#/speed/N5/vocab/3')
  await page.getByTestId('speed-start').click()
  const kinds = new Set<string>()
  for (let i = 0; i < 12; i++) {
    const item = page.getByTestId('speed-item')
    const text = await item.innerText()
    // The word, as text (its squares are only a picture of it).
    const word = (await item.locator('.sheet .sr-only, .q-text').first().textContent())!
    if (/\p{Script=Han}/u.test(word)) {
      kinds.add('reading')
      expect(text).toMatch(/reading|read /i)
      await expect(item.locator('rt, .sq-rt')).toHaveCount(0)
    }
    await page.keyboard.press('s')
    await expect(item).not.toHaveText(text)
  }
  expect(kinds).toContain('reading')
})

test('a quiz left before the change goes on: its answers stay, the questions taken out are left out, the total is right', async ({ page }) => {
  await start(page, 'chinese')
  // 24 questions then; ten of them only ask what the kanji show (二人, 友達, 病院 …), and are not asked any more.
  const path = '/quiz/take/5?src=vocab:N5:3,vocab:N5:4&types=meaning,synonym&n=30&order=lesson&mode=practice&v=2&rd=chinese&seed=5'
  await page.goto(`./#${path}`)
  await expect(page.getByTestId('quiz-about')).toContainText('14')
  await page.getByTestId('quiz-begin').click()
  await expect(page.getByTestId('quiz-progress')).toContainText('1 / 14')
  await page.keyboard.press('1')
  await expect(page.getByTestId('feedback')).toBeVisible()
  await page.goto('./#/')
  await expect(page.getByTestId('resume-card')).toBeVisible()
  /** As it was saved then: 二人 (gone now) right, 飲む wrong, of 24. */
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('jlpt.quizRuns.v1')!)
    const run = s.state.runs[0]
    Object.assign(run, { total: 24, answered: 2 })
    localStorage.setItem(`jlpt.quizRun:${run.id}`, JSON.stringify({ answers: [{ id: 'n5-v-0580', type: 'meaning', a: true }, { id: 'n5-v-0511', type: 'meaning', a: false }] }))
    localStorage.setItem('jlpt.quizRuns.v1', JSON.stringify(s))
  })
  await page.reload()
  await expect(page.getByTestId('resume-progress')).toHaveText('2 of 24 answered')
  await page.getByTestId('resume-quiz').click()
  // 14 of the questions still asked, and the one answered then.
  const items: string[] = []
  for (let i = 3; i <= 15; i++) {
    await expect(page.getByTestId('quiz-progress')).toContainText(`${i} / 15`)
    items.push((await question(page).getAttribute('data-items'))!)
    await page.keyboard.press('s')
    await page.getByTestId('next').click()
  }
  expect(items).not.toContain('n5-v-0466')
  expect(items).not.toContain('n5-v-0566')
  expect(new Set(items).size).toBe(13)
  await expect(page.getByTestId('quiz-score')).toHaveText('1 of 2 correct · 13 skipped')
})
