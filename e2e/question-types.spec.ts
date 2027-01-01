import { expect, noRecordings, test, type Page } from './test.ts'
import { unfold } from './builder.ts'

// The mixed question types, one test each: dictation, sentence building, error spotting, typed cloze, odd one out,
// best reply, sentence transformation, numbers by ear, minimal pairs and closest meaning. Each runs from a quiz
// link that asks only that type, answers with the keyboard or by tapping, and checks the feedback, the Mistakes
// list (with the kind of question) and the page width. A fake Japanese voice records what would be spoken.

interface Setup {
  lang?: 'en' | 'zh-Hant'
  theme?: 'light' | 'dark'
}

async function start(page: Page, { lang = 'en', theme = 'light' }: Setup = {}) {
  await noRecordings(page)
  await page.addInitScript(
    ({ lang, theme }) => {
      if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang, theme }, version: 1 }))
      // A Japanese voice that writes down what it is asked to say.
      const w = window as unknown as { __spoken: string[]; SpeechSynthesisUtterance: unknown; speechSynthesis?: Record<string, unknown> }
      w.__spoken = []
      const voice = { lang: 'ja-JP', localService: true, name: 'Test voice', voiceURI: 'test', default: true }
      w.SpeechSynthesisUtterance = class {
        text: string
        onstart?: () => void
        onend?: () => void
        constructor(text: string) {
          this.text = text
        }
        addEventListener(type: string, f: () => void) {
          if (type === 'end') this.onend = f
          if (type === 'start') this.onstart = f
        }
      }
      if (!w.speechSynthesis) w.speechSynthesis = { addEventListener: () => {} }
      const s = w.speechSynthesis
      Object.defineProperty(s, 'getVoices', { value: () => [voice], configurable: true })
      Object.defineProperty(s, 'cancel', { value: () => {}, configurable: true })
      Object.defineProperty(s, 'speak', {
        configurable: true,
        value: (u: { text: string; onstart?: () => void; onend?: () => void }) => {
          w.__spoken.push(u.text)
          setTimeout(() => {
            u.onstart?.()
            u.onend?.()
          }, 5)
        },
      })
    },
    { lang, theme },
  )
}

const quiz = (src: string, type: string, n = 3, seed = 7) => `./#/quiz/take/${seed}?src=${src}&types=${type}&n=${n}&order=mixed&mode=practice&seed=${seed}`

/** Open a quiz link and start it. */
async function openQuiz(page: Page, url: string) {
  await page.goto(url)
  await page.getByTestId('quiz-begin').click()
}

const lastSpoken = (page: Page) => page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken.at(-1) ?? '')

/** The Mistakes list as saved: id → the kind of question it was missed in. */
const savedMistakes = (page: Page) =>
  page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('jlpt.progress.v1') ?? '{}') as { state?: { mistakes?: Record<string, { t?: string }> } }
    return Object.fromEntries(Object.entries(raw.state?.mistakes ?? {}).map(([k, v]) => [k, v.t]))
  })

async function noSideways(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
}

async function question(page: Page, type: string) {
  const q = page.getByTestId('question')
  await expect(q).toBeVisible()
  await expect(q).toHaveAttribute('data-type', type)
  await noSideways(page)
  return q
}

async function next(page: Page) {
  await page.keyboard.press('Enter')
}

/** Choose option 1 with the keyboard; returns whether it was right (from the revealed options). */
async function chooseFirst(page: Page) {
  await page.keyboard.press('1')
  await expect(page.getByTestId('feedback')).toBeVisible()
  const right = (await page.getByTestId('option-0').getAttribute('data-correct')) === 'true'
  await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', String(right))
  return right
}

/** Type an answer and press Enter. */
async function typeAnswer(page: Page, text: string) {
  const input = page.getByTestId('reading-input')
  await input.fill(text)
  await input.press('Enter')
  await expect(page.getByTestId('feedback')).toBeVisible()
}

test.describe('phone, light, English', () => {
  test.use({ viewport: { width: 375, height: 760 } })

  test('dictation: hear a word, write it in kana; a wrong answer goes to Mistakes as dictation', { tag: '@live' }, async ({ page }) => {
    await start(page)
    await openQuiz(page, quiz('vocab:N5:3', 'dictation'))
    await question(page, 'dictation')
    // The word is heard, not shown.
    await expect(page.getByTestId('type-word')).toHaveCount(0)
    await expect.poll(() => lastSpoken(page)).not.toBe('')
    await typeAnswer(page, await lastSpoken(page))
    await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'true')
    await expect(page.getByTestId('type-word')).toBeVisible()
    await next(page)
    await question(page, 'dictation')
    await typeAnswer(page, 'ん')
    await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'false')
    expect(Object.values(await savedMistakes(page))).toContain('dictation')
  })

  test('numbers by ear: hear a time, date or price, type the digits', async ({ page }) => {
    await start(page)
    await openQuiz(page, quiz('topic:N5:numbers', 'numbers', 4))
    for (let i = 0; i < 4; i++) {
      await question(page, 'numbers')
      await expect.poll(() => lastSpoken(page)).not.toBe('')
      const spoken = await lastSpoken(page)
      const digits = spoken.match(/\d+/g)!.join(':')
      await typeAnswer(page, digits)
      await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'true')
      await page.evaluate(() => ((window as unknown as { __spoken: string[] }).__spoken.length = 0))
      await next(page)
    }
    await expect(page.getByTestId('quiz-results')).toBeVisible()
  })

  test('minimal pairs: pick the word that was said', async ({ page }) => {
    await start(page)
    await openQuiz(page, quiz('vocab:N4:1', 'minimalPair', 1))
    await question(page, 'minimalPair')
    await expect.poll(() => lastSpoken(page)).not.toBe('')
    const said = await lastSpoken(page)
    const options = await page.locator('[data-testid^="option-"]').allInnerTexts()
    expect(options).toHaveLength(2)
    const readingOf = (s: string) => s.match(/（([^）]*)）/)?.[1] ?? s.replace(/\s/g, '').replace(/^\d/, '')
    const i = options.findIndex((o) => readingOf(o.replace(/^\d\s*/, '')).trim() === said)
    expect(i).toBeGreaterThanOrEqual(0)
    await page.keyboard.press(String(i + 1))
    await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'true')
    await expect(page.getByTestId('explain')).toBeVisible()
  })

  test('sentence building: tap and keys build the sentence, Backspace undoes, every accepted order is right', async ({ page, browser }) => {
    await start(page)
    const url = quiz('grammar:N5:3', 'build', 2, 11)
    await openQuiz(page, url)
    await question(page, 'build')
    const tiles = page.locator('[data-testid^="tile-"]')
    const n = await tiles.count()
    expect(n).toBeGreaterThanOrEqual(3)
    // Tap one, take it back with Backspace, then press the numbers in shown order.
    await tiles.first().click()
    await expect(page.getByTestId('placed-0')).toBeVisible()
    await page.keyboard.press('Backspace')
    await expect(page.getByTestId('placed-0')).toHaveCount(0)
    for (let k = 1; k <= n; k++) await page.keyboard.press(String(k))
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('feedback')).toBeVisible()
    const order = (await page.getByTestId('build-answer').getAttribute('data-answer'))!.split(',').map(Number)
    await noSideways(page)

    // A friend with the same link builds it the book's way, by tapping: right.
    const other = await browser.newContext({ viewport: { width: 375, height: 760 } })
    const page2 = await other.newPage()
    await start(page2)
    await openQuiz(page2, url)
    await question(page2, 'build')
    for (const k of order) await page2.getByTestId(`tile-${k}`).click()
    await page2.getByTestId('build-check').click()
    await expect(page2.getByTestId('feedback')).toHaveAttribute('data-correct', 'true')
    await other.close()
  })

  test('error spotting: tap the wrong part, then see the fix', async ({ page }) => {
    await start(page)
    await openQuiz(page, quiz('grammar:N5:3', 'spot', 2))
    await question(page, 'spot')
    // The meaning decides what is wrong, so it stands above the sentence, in bold; the instruction refers to it.
    const meaning = (await page.getByTestId('spot-meaning').boundingBox())!
    const sentence = (await page.getByTestId('spot-parts').boundingBox())!
    expect(meaning.y + meaning.height).toBeLessThanOrEqual(sentence.y)
    expect(await page.getByTestId('spot-meaning').evaluate((el) => Number(getComputedStyle(el).fontWeight))).toBeGreaterThanOrEqual(600)
    await expect(page.getByTestId('question')).toContainText(/要表達上面的意思，哪個地方錯了？|To say this, which part is wrong\?/)
    const right = await chooseFirst(page)
    await expect(page.getByTestId('spot-fix')).toBeVisible()
    await expect(page.locator('[data-testid^="option-"][data-correct="true"]')).toHaveCount(1)
    if (!right) expect(Object.values(await savedMistakes(page))).toContain('spot')
    await next(page)
    // Skip with S: not a mistake.
    await question(page, 'spot')
    const before = Object.keys(await savedMistakes(page)).length
    await page.keyboard.press('s')
    await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'skipped')
    await page.getByTestId('next').click()
    await expect(page.getByTestId('quiz-results')).toBeVisible()
    expect(Object.keys(await savedMistakes(page)).length).toBe(before)
  })

  test('odd one out, closest meaning and best reply: the keyboard answers and the reason is shown', async ({ page }) => {
    await start(page)
    for (const [src, type] of [
      ['vocab:N5:3', 'odd'],
      ['vocab:N5:33', 'synonym'],
      ['listening:N5:quick', 'reply'],
    ] as const) {
      await openQuiz(page, quiz(src, type, 1))
      await question(page, type)
      await chooseFirst(page)
      if (type !== 'reply') await expect(page.getByTestId('explain')).toBeVisible()
    }
  })
})

test.describe('desktop, dark, Chinese', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('typed cloze and transformation: the right form is accepted, in either kana or kanji', async ({ page, browser }) => {
    await start(page, { lang: 'zh-Hant', theme: 'dark' })
    for (const type of ['typedCloze', 'transform'] as const) {
      const url = quiz('grammar:N5:7', type, 1, 5)
      await openQuiz(page, url)
      await question(page, type)
      await expect(page.getByTestId('type-sentence')).toBeVisible()
      if (type === 'typedCloze') {
        // Its own instruction, not the reading-passage blank's (both were once `q.cloze`).
        await expect(page.getByText('輸入空格中的答案')).toBeVisible()
        await expect(page.getByTestId('type-base')).toBeVisible()
        await expect(page.getByTestId('type-pattern')).toBeVisible()
      }
      await typeAnswer(page, 'ん')
      await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'false')
      // The answer to a blank stands in the blank (its reading over it), the answer to a transformation under the result.
      const reading =
        type === 'typedCloze'
          ? await page.getByTestId('question').locator('.blank-words').evaluate((el) => {
              const copy = el.cloneNode(true) as HTMLElement
              for (const ruby of copy.querySelectorAll('ruby')) ruby.replaceWith([...ruby.querySelectorAll('rt')].map((rt) => rt.textContent).join(''))
              return copy.textContent!.trim()
            })
          : (await page.getByTestId('type-answer').getAttribute('data-reading'))!
      expect(reading).toMatch(/^[ぁ-ゖー]+$/)
      expect(Object.values(await savedMistakes(page))).toContain(type)

      const other = await browser.newContext({ viewport: { width: 1280, height: 800 } })
      const page2 = await other.newPage()
      await start(page2, { lang: 'zh-Hant', theme: 'dark' })
      await openQuiz(page2, url)
      await question(page2, type)
      await typeAnswer(page2, reading)
      await expect(page2.getByTestId('feedback')).toHaveAttribute('data-correct', 'true')
      await other.close()
    }
  })

  test('lesson practice mixes the kinds: never three of one kind in a row', async ({ page }) => {
    await start(page, { lang: 'zh-Hant', theme: 'dark' })
    await page.goto('./#/practice/N5/grammar/3')
    const kinds: string[] = []
    for (;;) {
      const done = page.getByTestId('session-summary')
      const q = page.getByTestId('question')
      await expect(done.or(q)).toBeVisible()
      if (await done.isVisible()) break
      const type = (await q.getAttribute('data-type'))!
      kinds.push(type)
      const kind = await q.getAttribute('data-kind')
      if (kind === 'type') await typeAnswer(page, 'ん')
      else if (kind === 'build') {
        const n = await page.locator('[data-testid^="tile-"]').count()
        for (let k = 1; k <= n; k++) await page.keyboard.press(String(k))
        await page.keyboard.press('Enter')
      } else await page.keyboard.press('1')
      await expect(page.getByTestId('feedback')).toBeVisible()
      await page.getByTestId('next').click()
    }
    expect(kinds.length).toBeGreaterThanOrEqual(10)
    expect(new Set(kinds).size).toBeGreaterThanOrEqual(4)
    for (let i = 2; i < kinds.length; i++) expect(kinds[i] === kinds[i - 1] && kinds[i] === kinds[i - 2], kinds.join(' ')).toBe(false)
  })

  test('Settings: a kind switched off never comes up in practice', async ({ page }) => {
    await start(page, { lang: 'en', theme: 'dark' })
    await page.goto('./#/settings')
    await unfold(page, 'type-switches')
    for (const name of ['Sentence building', 'Find the mistake', 'Type the blank', 'Rewrite the sentence', 'Dictation', 'Common mistakes']) {
      const sw = page.getByRole('switch', { name, exact: true })
      await expect(sw).toHaveAttribute('aria-checked', 'true')
      await sw.click()
      await expect(sw).toHaveAttribute('aria-checked', 'false')
    }
    await page.goto('./#/practice/N5/grammar/3')
    for (;;) {
      const done = page.getByTestId('session-summary')
      const q = page.getByTestId('question')
      await expect(done.or(q)).toBeVisible()
      if (await done.isVisible()) break
      expect(['fill', 'order', 'pattern', 'similar']).toContain(await q.getAttribute('data-type'))
      await page.keyboard.press('1')
      await expect(page.getByTestId('feedback')).toBeVisible()
      await page.getByTestId('next').click()
    }
  })
})
