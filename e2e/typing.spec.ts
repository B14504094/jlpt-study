import { ready } from './taps.ts'
import { expect, test, type Page } from './test.ts'

// Typed answers, as they are really typed: a tap on the square, then one key at a time (never fill(), which sets the
// whole text at once and focuses the field by itself). The field is see-through; what the learner sees are the squares,
// so after every key they must say what the field says, also while an input method is composing.

const quiz = (src: string, types: string, rest = 'mode=practice', n = 5, reader = 'other') => `./#/quiz/take/7?src=${src}&types=${types}&n=${n}&order=mixed&${rest}&v=3&rd=${reader}&seed=7`

async function start(page: Page, reader = 'other', voice = true) {
  await page.addInitScript(([reader, voice]) => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader }, version: 1 }))
    // A Japanese voice that says nothing: heard questions are asked too.
    ;(window as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = class {
      constructor(public text: string) {}
      addEventListener() {}
    }
    Object.defineProperty(speechSynthesis, 'getVoices', { value: () => (voice ? [{ lang: 'ja-JP', localService: true, name: 'Test voice', voiceURI: 'test', default: true }] : []) })
    Object.defineProperty(speechSynthesis, 'speak', { value: () => {} })
  }, [reader, voice] as const)
}
async function open(page: Page, url: string) {
  await page.goto(url)
  await page.getByTestId('quiz-begin').click()
  await expect(page.getByTestId('question')).toHaveAttribute('data-kind', 'type')
}

const field = (page: Page) => page.getByTestId('reading-input')
const current = (page: Page) => page.locator('.typed-squares .sq-now')
/** What the field holds and what the squares show. */
const shown = (page: Page) =>
  field(page).evaluate((el) => ({
    field: (el as HTMLInputElement).value,
    squares: [...document.querySelectorAll('.typed-squares .sq-ch')].map((c) => c.textContent).join(''),
  }))

/** A finger or a mouse in the middle of something, wherever that lands. */
async function tap(page: Page, target: ReturnType<Page['locator']>, touch: boolean) {
  await ready(page)
  await target.scrollIntoViewIfNeeded()
  const r = (await target.boundingBox())!
  const [x, y] = [r.x + r.width / 2, r.y + r.height / 2]
  if (touch) await page.touchscreen.tap(x, y)
  else await page.mouse.click(x, y)
}
/** Nothing has the focus, as on a phone where the page may not open the keyboard by itself. */
const leave = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())

/** Press the keys one at a time; the squares say what the field says after each. */
async function press(page: Page, keys: string | string[]) {
  for (const key of keys) {
    await page.keyboard.press(key)
    const s = await shown(page)
    expect(s.squares, `after ${key} of ${[...keys].join('')}`).toBe(s.field)
  }
  return (await shown(page)).field
}

for (const [device, use] of [
  ['desktop', { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false }],
  ['touch', { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true }],
] as const)
  test.describe(device, () => {
    test.use(use)
    const touch = use.hasTouch

    test('a tap on the square opens the field, and the squares show the kana after every key @live', async ({ page }) => {
      await start(page)
      await open(page, quiz('vocab:N5:27', 'typedReading'))
      await leave(page)
      await expect(field(page)).not.toBeFocused()
      await tap(page, current(page), touch)
      await expect(field(page)).toBeFocused()
      for (const [keys, kana] of [
        ['gakkou', 'がっこう'],
        ['kippu', 'きっぷ'],
        ['kyou', 'きょう'],
        ['shinbun', 'しんぶn'], // (n waits for what follows)
        ['shinbunn', 'しんぶん'],
      ]) {
        expect(await press(page, keys)).toBe(kana)
        expect(await press(page, Array<string>(kana.length).fill('Backspace'))).toBe('')
      }
    })

    test('a dictation without its sound shows the word: a tap on its way to the square lands on the text, and opens the field', async ({ page }) => {
      // No voice, and a recording that turns out to be missing only when the test says so.
      await start(page, 'other', false)
      let missing = () => {}
      const said = new Promise<void>((ok) => (missing = ok))
      await page.route('**/audio/**', async (r) => {
        await said
        await r.fulfill({ status: 404 })
      })
      await open(page, quiz('vocab:N5:3', 'dictation'))
      await leave(page)
      const at = (await current(page).boundingBox())!
      await expect(page.getByTestId('type-word')).toHaveCount(0)
      missing()
      const word = page.getByTestId('type-word')
      await expect(word).toBeVisible()
      if (touch) expect((await current(page).boundingBox())!.y).toBeGreaterThan(at.y + at.height)
      // Where the square was, and on the word itself.
      const { x, y, width, height } = (await word.boundingBox())!
      for (const [px, py] of [
        [at.x + at.width / 2, at.y + at.height / 2],
        [x + width / 2, y + height / 2],
      ]) {
        await leave(page)
        await expect(field(page)).not.toBeFocused()
        await ready(page)
        if (touch) await page.touchscreen.tap(px, py)
        else await page.mouse.click(px, py)
        await expect(field(page)).toBeFocused()
      }
      expect(await press(page, 'kippu')).toBe('きっぷ')
    })

    test('romaji typed key by key is the right answer (しんぶn for しんぶん too)', async ({ page }) => {
      await start(page)
      await open(page, quiz('vocab:N5:27', 'typedReading', 'mode=practice', 40))
      const word = page.getByTestId('type-word')
      for (let i = 0; i < 40 && !(await word.innerText()).replace(/\s/g, '').includes('新聞'); i++) {
        await page.keyboard.press('a')
        await page.getByTestId('type-check').click()
        await page.getByTestId('next').click()
        await expect(page.getByTestId('feedback')).toHaveCount(0)
      }
      await leave(page)
      await tap(page, current(page), touch)
      expect(await press(page, 'shinbun')).toBe('しんぶn')
      await page.keyboard.press('Enter')
      await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'true')
    })

    // Every other place where an answer is typed.
    for (const [name, url, keys, value, reader] of [
      ['dictation', quiz('vocab:N5:3', 'dictation'), 'kippu', 'きっぷ'],
      ['numbers by ear', quiz('topic:N5:numbers', 'numbers'), '120', '120'],
      ['typed cloze', quiz('grammar:N5:7', 'typedCloze'), 'gakkou', 'がっこう'],
      ['transformation', quiz('grammar:N5:7', 'transform'), 'shite', 'して'],
      ['conjugation', quiz('conj:N5:te', 'conjTyped'), 'itte', 'いって'],
      ['reading of a kanji', './#/practice/N5/kanji/2', 'kyou', 'きょう', 'chinese'],
      ['custom quiz as a test', quiz('vocab:N5:27', 'typedReading', 'mode=test'), 'shinbunn', 'しんぶん'],
      ['typed cloze in a test', quiz('grammar:N5:7', 'typedCloze', 'mode=test'), 'kyou', 'きょう'],
    ] as [string, string, string, string, string?][])
      test(`every typing field: ${name}`, async ({ page }) => {
        await start(page, reader)
        await page.goto(url)
        if (url.includes('/quiz/')) await page.getByTestId('quiz-begin').click()
        const q = page.getByTestId('question')
        // (A kanji lesson asks other questions too, some not answered with a number: writing, building, pairs.)
        for (let i = 0; i < 40 && (await q.getAttribute('data-kind')) !== 'type'; i++) {
          await page.keyboard.press('s')
          await page.getByTestId('next').click()
          await expect(page.getByTestId('feedback')).toHaveCount(0)
        }
        await expect(q).toHaveAttribute('data-kind', 'type')
        await leave(page)
        await tap(page, current(page), touch)
        await expect(field(page)).toBeFocused()
        expect(await press(page, keys)).toBe(value)
        // The blank in the sentence is a way in too.
        const blank = page.getByTestId('type-sentence').locator('.sq-blank, .blank-run, .blank-box').first()
        if (/cloze/.test(name)) {
          await leave(page)
          await expect(field(page)).not.toBeFocused()
          await tap(page, blank, touch)
          await expect(field(page)).toBeFocused()
          await press(page, 'a')
          expect((await shown(page)).field).toBe(value + 'あ')
        }
      })

    test('every typing field: kana drill, in romaji', async ({ page }) => {
      await start(page)
      await page.goto('./#/kana/drill')
      await page.getByRole('radio', { name: '輸入', exact: true }).click()
      await page.getByTestId('kana-drill-start').click()
      await expect(field(page)).toBeAttached()
      await leave(page)
      await tap(page, current(page), touch)
      await expect(field(page)).toBeFocused()
      expect(await press(page, 'shi')).toBe('shi')
    })

    test('the cursor blinks in the square where the next character goes', async ({ page }) => {
      await start(page)
      await open(page, quiz('vocab:N5:27', 'typedReading'))
      const cursor = () =>
        page.locator('.typed-squares').evaluate((el) => {
          const on = [...el.querySelectorAll('.sq')].flatMap((s, i) => {
            const c = getComputedStyle(s, '::after')
            return c.content !== 'none' && c.visibility === 'visible' && parseFloat(c.width) >= 2 && parseFloat(c.height) >= 12 ? [{ i, name: c.animationName, n: c.animationIterationCount }] : []
          })
          return on.length === 1 ? on[0] : on
        })
      await leave(page)
      expect(await cursor()).toEqual([])
      await tap(page, current(page), touch)
      expect(await cursor()).toEqual({ i: 0, name: 'blink', n: 'infinite' })
      await press(page, 'gakkou')
      expect(await cursor()).toMatchObject({ i: 4 })
      // Back with the arrow keys, or by tapping a character: that is where typing goes on.
      await page.keyboard.press('ArrowLeft')
      await page.keyboard.press('ArrowLeft')
      await expect.poll(cursor).toMatchObject({ i: 2 })
      await tap(page, current(page), touch)
      await expect.poll(cursor).toMatchObject({ i: 4 })
      const second = (await page.locator('.typed-squares .sq').nth(1).boundingBox())!
      const at = [second.x + second.width * 0.2, second.y + second.height / 2] as const
      if (touch) await page.touchscreen.tap(...at)
      else await page.mouse.click(...at)
      await expect.poll(cursor).toMatchObject({ i: 1 })
      await page.keyboard.press('Backspace')
      expect(await shown(page)).toEqual({ field: 'っこう', squares: 'っこう' })
      // No blinking for those who asked for less motion: the cursor just stands there.
      await page.emulateMedia({ reducedMotion: 'reduce' })
      expect(await cursor()).toMatchObject({ i: 0, name: 'none' })
    })

    for (const [clock, rest] of [
      ['of the question', 'mode=test&sec=30'],
      ['of the test', 'mode=test&min=1'],
    ])
      test(`a test keeps the converted answer when the time ${clock} runs out`, async ({ page }) => {
        await start(page)
        await page.clock.install()
        await open(page, quiz('vocab:N5:27', 'typedReading', rest, 1))
        await leave(page)
        await tap(page, current(page), touch)
        expect(await press(page, 'gakkou')).toBe('がっこう')
        // The time runs out while the cursor is still in the field.
        await expect(field(page)).toBeFocused()
        await page.clock.fastForward(61_000)
        await expect(page.getByTestId('quiz-results')).toBeVisible()
        await page.getByText('檢視每一題').click()
        const answer = page.getByTestId('review-item')
        await expect(answer).toHaveCount(1)
        await expect(answer).toContainText('がっこう')
        await expect(answer).not.toContainText('がk')
      })

    test('a test keeps the converted answer when the learner goes on and comes back', async ({ page }) => {
      await start(page)
      await open(page, quiz('vocab:N5:27', 'typedReading', 'mode=test', 3))
      await leave(page)
      await tap(page, current(page), touch)
      await press(page, 'kippu')
      // (By script: a click would leave the field first.)
      await page.getByTestId('test-next').evaluate((el: HTMLElement) => el.click())
      await expect(field(page)).toHaveValue('')
      await page.getByRole('button', { name: '上一題' }).click()
      await expect(field(page)).toHaveValue('きっぷ')
      expect((await shown(page)).squares).toBe('きっぷ')
    })

    test('input methods: the squares follow what is being composed, in Japanese, in 注音 and on an English phone keyboard', async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'composition is driven through the Chrome DevTools protocol')
      await start(page)
      await open(page, quiz('vocab:N5:27', 'typedReading'))
      await leave(page)
      await tap(page, current(page), touch)
      const cdp = await page.context().newCDPSession(page)
      const compose = async (text: string) => {
        await cdp.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length })
        const s = await shown(page)
        expect(s.squares, `composing ${text}`).toBe(s.field)
        return s.field
      }
      const commit = async (text: string) => {
        await cdp.send('Input.insertText', { text })
        const s = await shown(page)
        expect(s.squares, `entered ${text}`).toBe(s.field)
        return s.field
      }
      const clear = async () => {
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Backspace')
        expect(await shown(page)).toEqual({ field: '', squares: '' })
      }
      // Japanese: full-width letters turn into kana, then into kanji.
      for (const text of ['ｇ', 'が', 'がｋ', 'がっｋ', 'がっこ', 'がっこう', '学校']) expect(await compose(text)).toBe(text)
      // Enter while composing belongs to the input method: nothing is checked.
      await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Process', code: 'Enter', windowsVirtualKeyCode: 229 })
      await expect(page.getByTestId('feedback')).toHaveCount(0)
      expect(await commit('学校')).toBe('学校')
      await clear()
      // 注音: the symbols, then the character; the next one is composed after it.
      for (const text of ['ㄒ', 'ㄒㄩ', 'ㄒㄩㄝ', 'ㄒㄩㄝˊ', '學', '學ㄒ', '學ㄒㄧ', '學ㄒㄧㄠˋ', '學校']) expect(await compose(text)).toBe(text)
      expect(await commit('學校')).toBe('學校')
      for (const text of ['ㄕ', 'ㄕㄥ', '生']) expect(await compose(text)).toBe('學校' + text)
      expect(await commit('生')).toBe('學校生')
      await clear()
      // Many Android keyboards compose English words: the letters still become kana.
      await compose('k')
      expect(await compose('ka')).toBe('か')
    })
  })
