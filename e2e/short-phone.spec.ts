import { ready } from './taps.ts'
import { expect, test, type Page } from './test.ts'

// The screens of real phones: an iPhone in Safari with its bars (390×664) and a small Android phone (360×640). Answering
// leaves the question where it is, and the result, the comparison and the translation are in sight without scrolling.
const SIZES = [
  { width: 390, height: 664 },
  { width: 360, height: 640 },
]
const question = (page: Page) => page.getByTestId('question')
const start = (page: Page) =>
  page.addInitScript(() => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader: 'chinese' }, version: 1 }))
  })
async function open(page: Page, src: string, types: string, n = 6) {
  await page.goto(`./#/quiz/take/5?src=${src}&types=${types}&n=${n}&order=lesson&mode=practice&v=3&rd=chinese&seed=5`)
  const begin = page.getByTestId('quiz-begin')
  await begin.or(question(page)).first().waitFor()
  if (await begin.count()) await begin.click()
  await expect(question(page)).toBeVisible()
}

/** Where the parts of the question are on the screen (not on the page: a page that scrolls has moved them). */
const places = (page: Page) =>
  question(page).evaluate((q) =>
    [...q.querySelectorAll('.q-do, .sheet, .sheet-line, .q-text, .blank-box, .answer, .typed, .spot-part, .tile')]
      .filter((el) => !el.closest('.invisible'))
      .map((el) => {
        const r = el.getBoundingClientRect()
        return `${el.className.toString().split(' ')[0]} ${[r.x, r.y, r.width, r.height].map(Math.round).join(' ')}`
      }),
  )

/** Answer the question on the screen (right or wrong) and give the places from just before. */
async function answer(page: Page) {
  const kind = await question(page).getAttribute('data-kind')
  let before: string[]
  await ready(page)
  if (kind === 'type') {
    await page.getByTestId('reading-input').fill('たべる')
    before = await places(page)
    await page.getByTestId('type-check').click()
  } else if (kind === 'build') {
    const tiles = page.getByTestId('build-tiles').locator('button')
    for (let i = 0; i < (await tiles.count()); i++) await tiles.nth(i).click()
    before = await places(page)
    await page.getByTestId('build-check').click()
  } else {
    before = await places(page)
    await page.getByTestId('option-1').click()
  }
  await expect(page.getByTestId('feedback')).toBeVisible()
  await expect.poll(() => page.locator('.panel').evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0)
  return before
}

for (const size of SIZES)
  for (const [name, asked] of Object.entries({
    choices: [
      ['grammar:N5:2', 'grammarFill'],
      ['grammar:N1:3', 'grammarFill'],
      ['vocab:N3:4', 'kanjiReading'],
      ['vocab:N2:5', 'context'],
      ['vocab:N4:6', 'kanjiWriting'],
    ],
    typed: [
      ['vocab:N4:4', 'typedReading'],
      ['grammar:N4:3', 'typedCloze'],
    ],
    parts: [
      ['grammar:N4:4', 'order'],
      ['grammar:N3:5', 'spot'],
      ['grammar:N2:9', 'spot'],
      ['grammar:N4:3', 'build'],
    ],
  }))
    test(`${size.width}×${size.height}: nothing moves, and the result and the translation are in sight (${name})`, async ({ page }) => {
      await page.setViewportSize(size)
      await start(page)
      for (const [src, types] of asked) {
        await open(page, src, types)
        for (let i = 0; i < 4 && (await question(page).count()); i++) {
          const where = `${src} ${types} ${i + 1}`
          const before = await answer(page)
          const after = await places(page)
          // (The tiles of a sentence that was built are taken away.)
          expect(after, where).toEqual(before.slice(0, after.length))
          expect(await page.evaluate(() => window.scrollY), where).toBe(0)
          const next = (await page.getByTestId('next').boundingBox())!
          expect(next.y + next.height, where).toBeLessThanOrEqual(size.height)
          for (const part of await page.locator('.verdict, .panel [data-needed]').all()) {
            const r = (await part.boundingBox())!
            expect(r.y, where).toBeGreaterThan(56)
            expect(r.y + r.height, where).toBeLessThanOrEqual(next.y)
          }
          // The sentence (and what was typed) stays in sight above the panel.
          const panel = (await page.locator('.panel').boundingBox())!
          const sentence = question(page).locator('.q-sentence, .q-text, .spot, .typed, [data-testid="build-answer"]').last()
          const s = (await sentence.boundingBox())!
          expect(s.y + s.height, where).toBeLessThanOrEqual(panel.y + 8)
          await page.getByTestId('next').click()
          await expect(page.getByTestId('feedback')).toHaveCount(0)
        }
      }
    })

for (const size of SIZES)
  test(`${size.width}×${size.height}: a false friend is compared directly under the result, before the translation`, async ({ page }) => {
    await page.setViewportSize(size)
    await start(page)
    // 丈夫, 変, 結構 … as single words and in sentences.
    let compared = 0
    let translated = 0
    for (const types of ['meaning', 'context']) {
      await open(page, 'vocab:N5:35,vocab:N5:26,vocab:N5:27,vocab:N4:24', types, 60)
      for (let i = 0; i < 60 && (await question(page).count()); i++) {
        const trap = /n5-v-0317|n5-v-0279|n5-v-0235|n5-v-0112|n4-v-0223|n4-v-0304/.test((await question(page).getAttribute('data-items'))!)
        if (!trap) {
          await page.keyboard.press('s')
          await page.getByTestId('next').click()
          await expect(page.getByTestId('feedback')).toHaveCount(0)
          continue
        }
        await answer(page)
        const versus = page.getByTestId('versus')
        await expect(versus.locator('dt')).toHaveText(['日文', '中文'])
        compared += 1
        // Directly under the result.
        expect(await versus.evaluate((el) => el.previousElementSibling!.classList.contains('verdict'))).toBe(true)
        const [v, r, n] = [(await page.locator('.verdict').boundingBox())!, (await versus.boundingBox())!, (await page.getByTestId('next').boundingBox())!]
        expect(r.y - (v.y + v.height)).toBeLessThanOrEqual(12)
        expect(r.y + r.height).toBeLessThanOrEqual(n.y)
        const translation = page.getByTestId('translation')
        if (await translation.count()) {
          translated += 1
          expect((await translation.boundingBox())!.y).toBeGreaterThanOrEqual(r.y + r.height)
        }
        await page.getByTestId('next').click()
        await expect(page.getByTestId('feedback')).toHaveCount(0)
      }
    }
    expect(compared).toBeGreaterThan(5)
    expect(translated).toBeGreaterThan(2)
  })

for (const size of [...SIZES, { width: 1440, height: 900 }])
  test(`${size.width}×${size.height}: 找錯 — the numbers and the marks never cover a reading or another part`, async ({ page }) => {
    await page.setViewportSize(size)
    await start(page)
    const covered = () =>
      page.getByTestId('spot-parts').evaluate((spot) => {
        const hit = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5
        const box = (el: Element) => el.getBoundingClientRect()
        const labels = [...spot.querySelectorAll('.spot-n, .spot-mark')].filter((el) => box(el).width > 0)
        return {
          labels: labels.length,
          over: labels.flatMap((l) =>
            [...spot.querySelectorAll('rt, .spot-part, .spot-n, .spot-mark')].filter((el) => el !== l && hit(box(l), box(el))).map((el) => `${l.textContent} over ${el.textContent}`),
          ),
        }
      })
    let readings = 0
    for (const src of ['grammar:N4:3,grammar:N4:4', 'grammar:N1:5']) {
      await open(page, src, 'spot', 8)
      for (let i = 0; i < 8 && (await question(page).count()); i++) {
        readings += await page.getByTestId('spot-parts').locator('rt').count()
        const before = await covered()
        expect(before.over).toEqual([])
        // (Numbers are for the keyboard: a phone has none.)
        expect(before.labels > 0).toBe(size.width >= 1024)
        await answer(page)
        const after = await covered()
        expect(after.over).toEqual([])
        expect(after.labels).toBeGreaterThan(0)
        await page.getByTestId('next').click()
        await expect(page.getByTestId('feedback')).toHaveCount(0)
      }
    }
    expect(readings).toBeGreaterThan(10)
  })

/** Every kind of question with choices, and where the course asks it. */
const CHOICES = {
  words: ['vocab:N3:4 meaning', 'vocab:N4:7 kanjiReading', 'vocab:N4:6 kanjiWriting', 'vocab:N2:5 context', 'vocab:N3:6 wordListen', 'vocab:N3:8 odd', 'vocab:N3:3,vocab:N3:4,vocab:N3:5 synonym', 'vocab:N4:8,vocab:N4:9 minimalPair'],
  grammar: ['grammar:N5:2 grammarFill', 'grammar:N1:3 grammarFill', 'grammar:N4:4 order', 'grammar:N2:4 order', 'grammar:N3:5 pattern'],
  others: ['kanji:N5:2 kanji', 'kanji:N4:3 kanjiReading', 'kanji:N4:3 kanjiWriting', 'topic:N5:particles topic', 'conj:N4:passive conjChoice', 'reading:N5:short reading', 'listening:N5:quick listening', 'listening:N5:quick reply'],
}
for (const size of SIZES)
  for (const [name, asked] of Object.entries(CHOICES))
    for (const reader of ['chinese', 'other'])
      test(`${size.width}×${size.height}: a right choice behind the panel is named in it (${name}, ${reader})`, async ({ page }) => {
        await page.setViewportSize(size)
        await page.addInitScript((reader) => {
          localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader }, version: 1 }))
          ;(window as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = class {
            constructor(public text: string) {}
            addEventListener() {}
          }
          Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [{ lang: 'ja-JP', localService: true, name: 'Test voice', voiceURI: 'test', default: true }] })
          Object.defineProperty(speechSynthesis, 'speak', { value: () => {} })
        }, reader)
        const seen: Record<string, number> = {}
        let covered = 0
        for (const line of asked) {
          const [src, types] = line.split(' ')
          await page.goto(`./#/quiz/take/5?src=${src}&types=${types}&n=8&order=lesson&mode=practice&v=3&rd=${reader}&seed=5`)
          const begin = page.getByTestId('quiz-begin')
          // (A quiz made for the other reader may have nothing of this kind.)
          await begin.or(page.getByTestId('quiz-empty')).first().waitFor()
          if (!(await begin.count())) continue
          await begin.click()
          await expect(question(page)).toBeVisible()
          for (let i = 0; i < 8 && (await question(page).count()); i++) {
            // Each of the choices in turn, and now and then none.
            if (i % 5 === 4) await page.keyboard.press('s')
            else await page.getByTestId(`option-${i % 5 % (await page.locator('[data-testid^="option-"]').count())}`).click()
            await expect(page.getByTestId('feedback')).toBeVisible()
            await expect.poll(() => page.locator('.panel').evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0)
            const r = await page.evaluate(() => {
              const said = (el: Element) => {
                const copy = el.cloneNode(true) as HTMLElement
                copy.querySelectorAll('rt, rp, [aria-hidden="true"], .answer-n, .mark').forEach((x) => x.remove())
                return copy.textContent!.replace(/\s/g, '')
              }
              const answer = document.querySelector('.answer[data-correct="true"], .spot-part[data-correct="true"]')!
              const panel = document.querySelector('.panel')!
              const [a, p, next] = [answer.getBoundingClientRect(), panel.getBoundingClientRect(), panel.querySelector('.stage-next')!.getBoundingClientRect()]
              const named = [...panel.querySelectorAll('[data-testid="right-answer"], [data-testid="versus"]')]
              return {
                hidden: a.bottom > p.top + 1 || a.top < 0,
                named: named.some((x) => said(x).includes(said(answer)) && x.getBoundingClientRect().bottom <= next.top + 1),
                row: !!panel.querySelector('[data-testid="right-answer"]'),
                text: said(answer),
              }
            })
            const where = `${line} ${i + 1}: ${r.text}`
            if (r.hidden) {
              covered++
              expect(r.named, where).toBe(true)
            }
            // In sight, it needs no second telling.
            else expect(r.row, where).toBe(false)
            seen[types] = (seen[types] ?? 0) + 1
            await page.getByTestId('next').click()
            await expect(page.getByTestId('feedback')).toHaveCount(0)
          }
        }
        expect(Object.keys(seen).length, JSON.stringify(seen)).toBeGreaterThanOrEqual(name === 'grammar' ? 3 : 5)
        expect(covered).toBeGreaterThan(5)
      })

test('spelling questions: 你選的 and 正確 stand clear of the squares at every width', async ({ page }) => {
  await start(page)
  const lengths = new Set<number>()
  for (const [src, n] of [
    ['vocab:N4:6,vocab:N5:9', 10],
    ['vocab:N3:20,vocab:N2:12', 10],
  ] as const) {
    await page.setViewportSize({ width: 360, height: 800 })
    await open(page, src, 'kanjiWriting', n)
    for (let i = 0; i < n && (await question(page).count()); i++) {
      // The choice on the right side, or below it: never the right one, so that both marks are there.
      for (const k of [1, 3]) if (!(await page.getByTestId('feedback').count())) await page.getByTestId(`option-${k}`).click()
      for (const width of [360, 390, 640, 768, 1024, 1280, 1440]) {
        await page.setViewportSize({ width, height: 800 })
        const gaps = await page.locator('.answer:has(.mark)').evaluateAll((els) =>
          els.map((el) => {
            const mark = el.querySelector('.mark')!.getBoundingClientRect()
            const text = el.querySelector('.sheet, .answer-text > *')!.getBoundingClientRect()
            return { gap: mark.left - text.right, inside: el.getBoundingClientRect().right - mark.right, n: el.querySelectorAll('.sq').length }
          }),
        )
        expect(gaps.length).toBeGreaterThan(0)
        for (const g of gaps) {
          lengths.add(g.n)
          expect(g.gap, `${src} ${i + 1}, ${width} px, ${g.n} characters`).toBeGreaterThanOrEqual(8)
          expect(g.inside).toBeGreaterThanOrEqual(2)
        }
      }
      await page.setViewportSize({ width: 360, height: 800 })
      await page.getByTestId('next').click()
      await expect(page.getByTestId('feedback')).toHaveCount(0)
    }
  }
  expect(lengths.size).toBeGreaterThan(2)
})
