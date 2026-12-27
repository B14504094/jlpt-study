import { readFileSync } from 'node:fs'
import { oldSteps, upTo } from '../tests/oldPaths.ts'
import { lineEnds, openFresh } from './line-ends.ts'
import { openStages } from './path.ts'
import { expect, noRecordings, test, type Page } from './test.ts'

// The chapters for readers of Chinese (的, 了, 如果, 好像, 讓) and the sounds they mix up: light pages at every size, only
// for whom they are meant, and nobody who is past them is sent back.
const NEW = [
  ['pronunciation', 'N5'],
  ['pitch-accent', 'N5'],
  ['noun-clauses', 'N5'],
  ['done-and-change', 'N5'],
  ['if-forms', 'N4'],
  ['seems-heard', 'N4'],
  ['be-let-make', 'N4'],
] as const

const start = (page: Page, lang: 'zh-Hant' | 'en', reader: 'chinese' | 'other', theme: 'light' | 'dark' = 'light') =>
  page.addInitScript(
    ([lang, reader, theme]) => {
      if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang, reader, theme, unlockAll: true }, version: 1 }))
    },
    [lang, reader, theme] as const,
  )
/** A Japanese voice, or none; what it is asked to say. */
const voice = async (page: Page, has: boolean) => {
  await noRecordings(page)
  await page.addInitScript((has) => {
    const said: string[] = ((window as unknown as { said: string[] }).said = [])
    class Utterance extends EventTarget {
      text: string
      constructor(text: string) {
        super()
        this.text = text
      }
    }
    Object.assign(window, { SpeechSynthesisUtterance: Utterance })
    Object.defineProperty(speechSynthesis, 'getVoices', { value: () => (has ? [{ lang: 'ja-JP', localService: true, name: 'Test voice', voiceURI: 'test', default: true }] : []) })
    Object.defineProperty(speechSynthesis, 'speak', { value: (u: Utterance) => (said.push(u.text), setTimeout(() => u.dispatchEvent(new Event('end')), 5)) })
    Object.defineProperty(speechSynthesis, 'cancel', { value: () => {} })
  }, has)
}

for (const [width, height, lang, theme] of [
  [360, 640, 'zh-Hant', 'light'],
  [360, 640, 'en', 'dark'],
  [820, 1100, 'zh-Hant', 'dark'],
  [1452, 900, 'zh-Hant', 'light'],
  [1452, 900, 'en', 'light'],
] as const)
  test(`the new pages at ${width}, ${lang}, ${theme}: nothing cut off, no word split, tables whole`, async ({ page }) => {
    await start(page, lang, 'chinese', theme)
    await page.setViewportSize({ width, height })
    for (const [topic, level] of NEW) {
      await openFresh(page, `./#/topic/${topic}?level=${level}`)
      await expect(page.locator('main h1')).toBeVisible()
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), topic).toBeLessThanOrEqual(0)
      expect.soft((await lineEnds(page)).wrong, topic).toEqual([])
      if (topic !== 'pronunciation' && topic !== 'pitch-accent') {
        // Four short sections and one table; the table does not have to be moved sideways on a phone either.
        await expect(page.locator('main table')).toHaveCount(1)
        await expect(page.locator('main section h2, main section h3')).toHaveCount(4)
        await expect(page.locator('main .side-scroll')).toHaveAttribute('data-more', '')
      }
    }
    // Two words side by side, each with its button on the same line.
    await openFresh(page, './#/topic/seems-heard?level=N4')
    const pair = page.locator('.pairs > li').first().locator('> div')
    const [a, b] = [(await pair.nth(0).boundingBox())!, (await pair.nth(1).boundingBox())!]
    expect(Math.abs(a.y - b.y)).toBeLessThan(1)
    expect(b.x).toBeGreaterThan(a.x + a.width - 1)
  })

test('the three N4 chapters are for readers of Chinese only', async ({ page }) => {
  await start(page, 'en', 'other')
  await page.goto('./#/learn')
  await expect(page.locator('main a[href="#/topic/giving-receiving"], main a[href^="#/topic/giving-receiving?"]').first()).toBeVisible()
  await expect(page.locator('main a[href^="#/topic/noun-clauses"]')).not.toHaveCount(0)
  for (const t of ['if-forms', 'seems-heard', 'be-let-make']) await expect(page.locator(`main a[href^="#/topic/${t}"]`)).toHaveCount(0)
  await page.goto('./#/path/N4')
  await openStages(page)
  await expect(page.getByTestId('step-topic:giving-receiving')).toHaveCount(1)
  await expect(page.getByTestId('step-topic:if-forms')).toHaveCount(0)
  // The two N5 pages are for everybody; the comparison with Chinese is not.
  await page.goto('./#/topic/noun-clauses?level=N5')
  await expect(page.locator('main section').first()).toContainText('no word for')
  await expect(page.locator('main')).not.toContainText('Chinese')
  await page.goto('./#/topic/pronunciation?level=N5')
  await expect(page.locator('main section h2, main section h3')).toHaveCount(4)
})

type Quiz = { ask?: { zhHant: string }; hear?: string; options: (string | { zhHant: string })[]; answer: number }
const plain = (o: string | { zhHant: string }) => (typeof o === 'string' ? o : o.zhHant).replace(/\{([^|}]*)\|[^}]*\}/g, '$1')
const sounds = JSON.parse(readFileSync(new URL('../src/data/topics/pronunciation.json', import.meta.url), 'utf8')) as { levels: { sections: { quiz: Quiz[] }[] }[] }
const quizzes = sounds.levels[0].sections.flatMap((s) => s.quiz)

/** Answers every question of one round about the sounds, all of them right; the questions that were asked (`before`: in the round before). */
async function drill(page: Page, before: Quiz[] = []): Promise<Quiz[]> {
  const asked: Quiz[] = []
  for (;;) {
    const question = page.getByTestId('question')
    await expect(question.or(page.getByTestId('session-summary'))).toBeVisible()
    if (await page.getByTestId('session-summary').isVisible()) return asked
    const shown = await question.locator('button[data-testid^="option-"]').evaluateAll((els) =>
      els.map((e) => {
        const copy = e.cloneNode(true) as HTMLElement
        for (const x of copy.querySelectorAll('rt, rp, .sr-only')) x.remove()
        return copy.textContent!
      }),
    )
    const fits = quizzes.filter((q) => !asked.includes(q) && q.options.length === shown.length && q.options.every((o) => shown.some((s) => s.includes(plain(o)))))
    const q = (fits.find((q) => !before.includes(q)) ?? fits[0])!
    expect(q, shown.join(' / ')).toBeDefined()
    asked.push(q)
    await question.getByTestId(`option-${shown.findIndex((s) => s.includes(plain(q.options[q.answer])))}`).click()
    await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'true')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('feedback')).toHaveCount(0)
  }
}

test('the sounds: words to tell apart by ear, and with neither a voice nor a connection they are left out', async ({ browser }) => {
  // (The 20 questions of the chapter come in rounds of ten, those never asked first.)
  const run = async (has: boolean) => {
    const context = await browser.newContext()
    const page = await context.newPage()
    await start(page, 'zh-Hant', 'chinese')
    await voice(page, has)
    // (Without a voice there are still the recordings, but not without a connection.)
    if (!has) await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { get: () => false }))
    await page.goto('./#/topic/pronunciation/drill/N5')
    const asked = await drill(page)
    expect(asked).toHaveLength(10)
    await page.getByTestId('session-summary').getByRole('button', { name: '再練一次' }).click()
    asked.push(...(await drill(page, asked)))
    const said = await page.evaluate(() => (window as unknown as { said: string[] }).said)
    await context.close()
    return { asked, said }
  }
  const [withVoice, without] = await Promise.all([run(true), run(false)])
  expect(withVoice.asked).toHaveLength(20)
  expect(new Set(withVoice.asked).size).toBe(20)
  expect(withVoice.asked.filter((q) => q.hear).map((q) => q.hear)).toHaveLength(5)
  expect(withVoice.said).toEqual(expect.arrayContaining(['ぎん', 'まだ', 'いたい', 'いつ', 'つうがく']))
  expect(new Set(without.asked).size).toBe(15)
  expect(without.asked.filter((q) => q.hear)).toEqual([])
})

test('at 57 of the 115 N5 steps: the same next step, the new chapters ahead, 「新」 on the sounds until they are passed', async ({ page }) => {
  const old = oldSteps('N5', 'chinese', 7)
  const state = { mistakes: {}, days: {}, conj: {}, speed: {}, unlocked: ['N5'], last: 'N5', ...upTo('N5', 'chinese', 57, [], 7) }
  await page.addInitScript((state) => {
    if (localStorage.getItem('jlpt.progress.v1')) return
    localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader: 'chinese' }, version: 1 }))
    localStorage.setItem('jlpt.progress.v1', JSON.stringify({ state, version: 7 }))
  }, state)
  await voice(page, false)
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('./#/path/N5')
  const next = old[57]
  expect(next.kind).toBe('grammar')
  await expect(page.getByTestId(`step-grammar:${(next as { lesson: number }).lesson}`)).toContainText('現在')
  await expect(page.getByTestId('path')).toContainText('已完成 57/117 步')
  await openStages(page)
  for (const t of ['noun-clauses', 'done-and-change']) await expect(page.getByTestId(`step-topic:${t}`)).toHaveAttribute('data-complete', 'false')
  await expect(page.getByTestId('new-label')).toHaveCount(1)
  const sounds = page.getByTestId('step-topic:pronunciation')
  await expect(sounds).toHaveAttribute('data-complete', 'true')
  await expect(sounds.getByTestId('new-label')).toHaveText('新')

  // Its questions, passed once more, take the mark away.
  await sounds.click()
  await page.getByTestId('topic-drill').click()
  await drill(page)
  await page.goto('./#/path/N5')
  await openStages(page)
  await expect(page.getByTestId('step-topic:pronunciation')).toHaveAttribute('data-complete', 'true')
  await expect(page.getByTestId('new-label')).toHaveCount(0)
})
