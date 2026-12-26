import { readFileSync } from 'node:fs'
import { openStages } from './path.ts'
import { expect, test, type Page } from './test.ts'

// A topic chapter asks ten questions at a time: those never asked first, also after a reload; and a chapter that is
// finished stays finished, however a later round goes.

interface Quiz { id: string; options: (string | { en: string })[]; answer: number }
interface Topic { levels: { level: string; sections: { quiz: Quiz[] }[] }[] }
const quizzesOf = (id: string, level: string) =>
  (JSON.parse(readFileSync(new URL(`../src/data/topics/${id}.json`, import.meta.url), 'utf8')) as Topic).levels.find((l) => l.level === level)!.sections.flatMap((s) => s.quiz)
const plain = (o: string | { en: string }) => (typeof o === 'string' ? o : o.en).replace(/\{([^|}]*)\|[^}]*\}/g, '$1')

const start = (page: Page, done: Record<string, unknown> = {}) =>
  page.addInitScript((done) => {
    if (localStorage.getItem('jlpt.settings.v1')) return
    localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en', reader: 'other', unlockAll: true }, version: 1 }))
    localStorage.setItem('jlpt.progress.v1', JSON.stringify({ state: { done }, version: 7 }))
  }, done)

/** One round, every answer right or every answer wrong: the questions that were asked. */
async function round(page: Page, quizzes: Quiz[], right: boolean): Promise<string[]> {
  const asked: string[] = []
  for (;;) {
    const question = page.getByTestId('question')
    await expect(question.or(page.getByTestId('session-summary'))).toBeVisible()
    if (await page.getByTestId('session-summary').isVisible()) return asked
    const id = (await question.getAttribute('data-items'))!
    asked.push(id)
    const quiz = quizzes.find((q) => q.id === id)!
    const shown = await question.locator('button[data-testid^="option-"]').evaluateAll((els) =>
      els.map((e) => {
        const copy = e.cloneNode(true) as HTMLElement
        for (const x of copy.querySelectorAll('rt, rp, .sr-only')) x.remove()
        return copy.textContent!
      }),
    )
    const wanted = quiz.options.filter((_, i) => (i === quiz.answer) === right).map(plain)
    await question.getByTestId(`option-${shown.findIndex((s) => wanted.some((w) => s.endsWith(w)))}`).click()
    await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', String(right))
    await page.getByTestId('next').click()
    await expect(page.getByTestId('feedback')).toHaveCount(0)
  }
}

test('ten questions a round, the second round asks others, and a finished chapter stays finished', async ({ page }) => {
  await start(page)
  const quizzes = quizzesOf('done-and-change', 'N5')
  expect(quizzes.length).toBeGreaterThanOrEqual(20)
  await page.goto('./#/topic/done-and-change?level=N5')
  await expect(page.locator('main')).toContainText('10 questions at a time')
  await page.getByTestId('topic-drill').click()
  const first = await round(page, quizzes, true)
  expect(new Set(first).size).toBe(10)
  await expect(page.getByTestId('session-summary')).toContainText('100%')

  // After a reload the app still knows what it asked.
  await page.reload()
  const second = await round(page, quizzes, false)
  expect(second.filter((id) => first.includes(id))).toEqual([])
  expect(new Set(second).size).toBe(10)
  await expect(page.getByTestId('session-summary')).toContainText('0%')

  await page.goto('./#/path/N5')
  await openStages(page)
  await expect(page.getByTestId('step-topic:done-and-change')).toHaveAttribute('data-complete', 'true')
})

test('a chapter finished before it had more questions is still finished', async ({ page }) => {
  await start(page, { 'topic:particles:N5': { at: 5, score: 90 } })
  await page.goto('./#/topic/particles?level=N5')
  await expect(page.locator('main')).toContainText('90')
  await page.goto('./#/path/N5')
  await openStages(page)
  await expect(page.getByTestId('step-topic:particles')).toHaveAttribute('data-complete', 'true')
})
