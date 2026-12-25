import { expect, test, type Page } from './test.ts'

// A line of Japanese ends only where lib/squares.ts allows it (<wbr>) or after a mark such as 「、」, also inside a
// highlighted word and in a sentence quoted in an explanation. (tests/line-breaks.test.ts checks the places themselves.)
// Safari and Firefox break lines in their own way: E2E_BROWSERS=all.

test.use({ viewport: { width: 360, height: 740 } })

const start = (page: Page) =>
  page.addInitScript(() => {
    if (localStorage.getItem('jlpt.settings.v1')) return
    localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader: 'chinese', unlockAll: true }, version: 1 }))
  })

/** The line ends at a place that is not allowed (「書いて|もらう」), and how many line ends were looked at. */
const lineEnds = (page: Page) =>
  page.evaluate(() => {
    const wrong: string[] = []
    let seen = 0
    const range = document.createRange()
    for (const el of document.querySelectorAll<HTMLElement>('main [lang="ja"]')) {
      if (el.parentElement!.closest('[lang="ja"]') || el.closest('.sheet, table, .sr-only') || !el.checkVisibility()) continue
      let text = ''
      let bottom = -1
      let free = false
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_ALL)
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        if (n instanceof HTMLElement) {
          // A box (a blank, a control) and a line of its own are no part of a word.
          if (n.tagName === 'WBR' || !/^(inline|ruby.*)$/.test(getComputedStyle(n).display)) free = true
          continue
        }
        if (!(n instanceof Text) || n.parentElement!.closest('rt, .sr-only, .blank-box, .slot')) continue
        for (let i = 0; i < n.data.length; i++) {
          range.setStart(n, i)
          range.setEnd(n, i + 1)
          const r = range.getBoundingClientRect()
          if (/\s/.test(n.data[i])) free = true
          if (!r.width || /\s/.test(n.data[i])) continue
          if (bottom >= 0 && r.bottom - bottom > 20) {
            seen++
            if (!free && /[\p{L}ー]$/u.test(text) && /[\p{L}ー]/u.test(n.data[i])) wrong.push(`${text.slice(-6)}|${n.data.slice(i, i + 5)}`)
          }
          bottom = r.bottom
          text += n.data[i]
          free = false
        }
      }
    }
    return { wrong, seen }
  })
/** What goes past the edge of the phone, apart from what scrolls by itself. */
const cutOff = (page: Page) =>
  page.evaluate(() => {
    const width = document.documentElement.clientWidth
    const out = document.documentElement.scrollWidth > width ? ['the page scrolls sideways'] : []
    for (const el of document.querySelectorAll('main .phrased, main .sheet, main .slot, main .blank-box')) {
      const r = el.getBoundingClientRect()
      if (r.width && (r.right > width + 1 || r.left < -1) && !el.closest('.side-scroll, .sr-only')) out.push(el.textContent!)
    }
    return out
  })
const open = async (page: Page, route: string) => {
  await page.goto(`./#/${route}`)
  await expect(page.locator('main h1').first()).toBeAttached()
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
}

test('on a phone no line ends inside a word: examples, explanations, readings, topics, lists', async ({ page }) => {
  await start(page)
  let seen = 0
  for (const route of ['level/N2/grammar/3', 'level/N1/grammar/6', 'level/N4/vocab/3', 'reading/n2-rd-002', 'topic/giving-receiving?level=N4', 'conjugation', 'level/N5?tab=grammar', 'level/N3/vocab/9']) {
    await open(page, route)
    await page.evaluate(() => document.querySelectorAll('main details').forEach((d) => d.setAttribute('open', '')))
    const found = await lineEnds(page)
    seen += found.seen
    expect.soft(found.wrong, route).toEqual([])
    expect.soft(await cutOff(page), route).toEqual([])
  }
  expect(seen).toBeGreaterThan(150)
})

for (const type of ['grammarFill', 'order', 'typedCloze', 'spot']) {
  test(`on a phone a question (${type}) fits, and no line ends inside a word`, async ({ page }) => {
    await start(page)
    const progress = page.getByTestId('quiz-progress').first()
    await page.goto(`./#/quiz/take/7?src=grammar:N4:3,grammar:N2:3,grammar:N1:6&types=${type}&n=5&order=mixed&mode=practice&v=3&rd=chinese&seed=7`)
    await page.getByTestId('quiz-begin').click()
    await page.evaluate(() => document.fonts.ready)
    for (let i = 1; i <= 5; i++) {
      await expect(page.getByTestId('question')).toHaveAttribute('data-type', type === 'grammarFill' ? 'fill' : type)
      await expect(progress).toContainText(`${i} / 5`)
      expect((await lineEnds(page)).wrong, `question ${i}`).toEqual([])
      expect(await cutOff(page), `question ${i}`).toEqual([])
      if (type === 'typedCloze') {
        await page.locator('main input[type="text"]').fill('あ')
        await page.keyboard.press('Enter')
      } else await page.keyboard.press('1')
      await expect(page.getByTestId('feedback')).toBeVisible()
      expect((await lineEnds(page)).wrong, `question ${i}, answered`).toEqual([])
      expect(await cutOff(page), `question ${i}, answered`).toEqual([])
      await page.keyboard.press('Enter')
    }
  })
}
