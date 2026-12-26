import { expect, test, type Page } from './test.ts'
import { openStages } from './path.ts'

// Steps teach before they use: Sentence basics teaches concepts only (word order, particles, です／ます), each
// conjugated form comes in the lesson that teaches it, plain forms come after the lessons that teach them, and a
// sentence that still uses something taught later says so, with a link to the lesson.
const start = (page: Page, lang: 'en' | 'zh-Hant') =>
  page.addInitScript((lang) => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang }, version: 1 }))
  }, lang)

/** The path's step keys in order. */
const order = async (page: Page, level: string) => {
  await page.goto(`./#/path/${level}`)
  await openStages(page)
  const ids = await page.locator('[data-testid^="step-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.slice(5)))
  return (key: string) => {
    expect(ids, key).toContain(key)
    return ids.indexOf(key)
  }
}

test('N5: Sentence basics is concepts only; each form comes with its lesson; Polite and plain comes after the plain forms', async ({ page }) => {
  await start(page, 'en')
  const at = await order(page, 'N5')
  expect(at('topic:sentence-basics')).toBe(2)
  for (const g of ['grammar:7', 'grammar:8', 'grammar:9']) expect(at('topic:polite-plain')).toBeGreaterThan(at(g))
  expect(at('topic:ending-particles')).toBeGreaterThan(at('topic:polite-plain'))
  // The school words (学生, 先生) before grammar 1; the adjective words before the adjective lesson; the particles
  // page, whose examples use adjectives and past forms, after it.
  expect(at('vocab:5')).toBeLessThan(at('grammar:1'))
  for (const v of ['vocab:9', 'vocab:10', 'vocab:11']) expect(at(v)).toBeLessThan(at('grammar:5'))
  expect(at('topic:particles')).toBeGreaterThan(at('grammar:5'))

  await page.goto('./#/topic/sentence-basics?level=N5')
  const basics = page.getByTestId('topic-sentence-basics')
  await expect(basics).toContainText('Particles show each word')
  for (const form of ['ません', 'くない', 'かった', 'でした', 'かなかった']) await expect(basics).not.toContainText(form)
  await page.goto('./#/topic/polite-plain?level=N5')
  await expect(page.getByTestId('topic-polite-plain')).toContainText('かなかった')
})

test('the Sentence basics drill tests ideas only and lists the meaning of every word it uses', async ({ page }) => {
  await start(page, 'zh-Hant')
  await page.goto('./#/topic/sentence-basics/drill/N5')
  const seen = new Set<string>()
  // (12 questions, ten a round: the second round has the rest.)
  for (let n = 0; n < 20; n++) {
    const question = page.getByTestId('question')
    if (n === 10) await page.getByTestId('session-summary').getByRole('button', { name: '再練一次' }).click()
    await expect(question).toBeVisible()
    const text = (await question.innerText()).replace(/\s+/g, '')
    for (const form of ['ません', 'ました', 'くない', 'かった', 'でした', 'じゃ']) expect(text, text).not.toContain(form)
    // A question with Japanese words shows them with their meaning (わたし → 我).
    if (text.includes('わたし')) {
      await expect(page.getByTestId('gloss')).toContainText('わたし')
      await expect(page.getByTestId('gloss')).toContainText('我')
      seen.add('gloss')
    }
    await page.getByTestId('option-0').click()
    await page.getByTestId('next').click()
  }
  expect(seen.has('gloss')).toBe(true)
})

test('N4: the conjugation lessons come before the grammar that uses them, and reading and listening after what they use', async ({ page }) => {
  await start(page, 'en')
  const at = await order(page, 'N4')
  expect(at('conjugation:passive')).toBeLessThan(at('grammar:8'))
  expect(at('conjugation:passive')).toBeGreaterThan(at('grammar:7'))
  expect(at('reading:short')).toBeGreaterThan(at('grammar:6'))
  expect(at('conjugation:causativePassive')).toBeLessThan(at('grammar:9'))
  expect(at('listening:utterance')).toBeGreaterThan(at('grammar:9'))
  expect(at('listening:quick')).toBeGreaterThan(at('reading:medium'))
})

test('a sentence that uses a later form says so and links to the lesson that teaches it', async ({ page }) => {
  await start(page, 'zh-Hant')
  await page.goto('./#/level/N5/vocab/2')
  const note = page.getByTestId('ahead-note').filter({ hasText: 'ないから' }).first()
  await expect(note).toContainText('之後會學到：')
  await expect(note).toContainText('N5 文法第 9 課')
  await note.getByRole('link', { name: 'N5 文法第 9 課' }).click()
  await expect(page).toHaveURL(/#\/level\/N5\/grammar\/9$/)
})

test('the drill linked from the path drills only the forms that level has taught', async ({ page }) => {
  await start(page, 'en')
  await page.goto('./#/conjugation/drill?level=N5')
  await expect(page.getByTestId('pick-te')).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByTestId('pick-potential')).toHaveAttribute('aria-checked', 'false')
  await page.goto('./#/conjugation/drill?level=N4')
  await expect(page.getByTestId('pick-passive')).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByTestId('pick-te')).toHaveAttribute('aria-checked', 'true')
})
