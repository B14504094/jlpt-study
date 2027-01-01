import { expect, test, type Page } from './test.ts'

// Group 4: Live layout & readability proof tests (150% text overflow at 390 px, mid-word breaks
// in narrow choices, Fold note truncation, 基準分數 wrapping, Kanji card reading overlap,
// stroke number legibility, plus dark-mode contrast and desktop feedback regression guards).

const start = (page: Page, { lang = 'zh-Hant', reader = 'chinese', theme = 'light', scale = 1 }: { lang?: 'en' | 'zh-Hant'; reader?: 'chinese' | 'other'; theme?: 'light' | 'dark'; scale?: number } = {}) =>
  page.addInitScript(
    ({ state, scale }) => {
      if (!localStorage.getItem('jlpt.settings.v1')) {
        localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state, version: 1 }))
      }
      if (scale !== 1) {
        const s = document.createElement('style')
        s.textContent = `html { font-size: ${Math.round(scale * 100)}% !important; }`
        document.addEventListener('DOMContentLoaded', () => document.head.appendChild(s))
      }
    },
    { state: { lang, reader, theme, furigana: 'always', romaji: false, showBoth: false, estimate: true, unlockAll: true }, scale },
  )

const N5_AND_CORE_ROUTES = [
  '/#/',
  '/#/learn',
  '/#/path/N5',
  '/#/kana',
  '/#/level/N5/vocab/1',
  '/#/level/N5/grammar/1',
  '/#/level/N5/kanji/1',
  '/#/kanji/n5-k-001',
  '/#/guide/N5',
  '/#/guide/N1',
  '/#/settings',
  '/#/conjugation',
  '/#/quiz/N5',
  '/#/search',
  '/#/progress',
]

test.describe('Group 4: live layout and readability', () => {
  for (const [lang, reader] of [
    ['zh-Hant', 'chinese'],
    ['en', 'other'],
  ] as const) {
    test(`150% text at 390 px causes no horizontal overflow across N5 & core pages (${lang})`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await start(page, { lang, reader, scale: 1.5 })
      const bad: string[] = []
      for (const route of N5_AND_CORE_ROUTES) {
        await page.goto(`.${route}`)
        await page.locator('main h1').first().waitFor()
        await page.waitForLoadState('networkidle')
        const res = await page.evaluate(() => {
          const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth
          const headerOver = [...document.querySelectorAll('header *')]
            .filter((el) => {
              const r = el.getBoundingClientRect()
              const cs = getComputedStyle(el)
              return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && r.right > window.innerWidth + 0.5
            })
            .map((el) => `${el.tagName.toLowerCase()}:${(el.textContent || '').trim().slice(0, 20)}`)
          return { overflow, headerOver }
        })
        if (res.overflow > 0 || res.headerOver.length > 0) {
          bad.push(`${route}: overflow=${res.overflow}px header=${res.headerOver.join(',')}`)
        }
      }
      expect(bad).toEqual([])
    })
  }

  for (const [width, scale, lang, reader] of [
    [320, 1, 'en', 'other'],
    [320, 1, 'zh-Hant', 'chinese'],
    [390, 1.5, 'en', 'other'],
    [390, 1.5, 'zh-Hant', 'chinese'],
  ] as const) {
    test(`short practice choices never break mid-word at ${width}px @ ${Math.round(scale * 100)}% (${lang})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      await start(page, { lang, reader, scale })
      const broken: string[] = []
      let checked = 0
      // Seeded short-choice quizzes (kanji readings & N5 grammar fill) always draw .answers[data-size="short"] cleanly
      for (const srcQuery of [
        `src=vocab:N4:7&types=kanjiReading&n=6&order=lesson&mode=practice&v=3&rd=${reader}&seed=5`,
        `src=grammar:N5:2&types=grammarFill&n=6&order=lesson&mode=practice&v=3&rd=${reader}&seed=5`,
      ]) {
        await page.goto(`./#/quiz/take/5?${srcQuery}`)
        const begin = page.getByTestId('quiz-begin')
        await begin.waitFor()
        await begin.click()
        for (let i = 0; i < 6; i++) {
          await page.locator('.stage').waitFor()
          const info = await page.evaluate(() => {
            const box = document.querySelector('.answers[data-size="short"]')
            if (!box) return []
            return [...box.querySelectorAll('.answer-text')].map((el) => {
              const lines = new Set<number>()
              const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
              for (let n = walk.nextNode(); n; n = walk.nextNode()) {
                if (!n.textContent?.trim() || n.parentElement?.closest('rt, .sr-only')) continue
                const range = document.createRange()
                range.selectNodeContents(n)
                for (const r of range.getClientRects()) {
                  if (r.width > 0 && r.height > 0) lines.add(Math.round(r.bottom / 12))
                }
              }
              return { text: el.textContent?.trim() ?? '', lineCount: Math.max(0, lines.size) }
            })
          })
          for (const item of info) {
            checked++
            if (item.lineCount > 1) broken.push(`${srcQuery} q${i}: ${item.text} (${item.lineCount} lines)`)
          }
          await page.getByTestId('skip').click()
          const next = page.getByTestId('next')
          if (await next.isVisible()) await next.click()
          else break
          if (await page.getByTestId('session-summary').isVisible().catch(() => false)) break
        }
      }
      expect(checked).toBeGreaterThanOrEqual(24)
      expect(broken).toEqual([])
    })
  }

  test('Guide and Settings Fold notes never clip, and 基準分數 stays wide enough at 150%', async ({ page }) => {
    for (const [w, scale] of [
      [320, 1],
      [360, 1],
      [390, 1],
      [390, 1.5],
    ]) {
      await page.setViewportSize({ width: w, height: 844 })
      await start(page, { lang: 'en', reader: 'other', scale })
      await page.goto('./#/guide/N2')
      await page.getByTestId('guide-scoring').waitFor()
      const clippedNotes = await page.evaluate(() =>
        [...document.querySelectorAll('.fold-note')]
          .filter((el) => el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.textContent?.trim()),
      )
      expect(clippedNotes, `Guide N2 en ${w}px @ ${scale * 100}%`).toEqual([])
    }

    await page.setViewportSize({ width: 390, height: 844 })
    await start(page, { lang: 'zh-Hant', reader: 'chinese', scale: 1.5 })
    await page.goto('./#/settings')
    await page.getByTestId('type-switches').waitFor()
    const settingsClipped = await page.evaluate(() =>
      [...document.querySelectorAll('.fold-note')]
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => el.textContent?.trim()),
    )
    expect(settingsClipped).toEqual([])

    await page.goto('./#/guide/N5')
    await page.getByTestId('guide-scoring').waitFor()
    const passHeaderWidth = await page.locator('[data-testid="guide-scoring"] th').nth(2).evaluate((el) => el.getBoundingClientRect().width)
    expect(passHeaderWidth).toBeGreaterThanOrEqual(96)
  })

  test('Kanji card key-word readings never touch or overlap adjacent word readings', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await start(page, { lang: 'zh-Hant', reader: 'chinese' })
    const collisions: string[] = []
    for (const route of ['/#/level/N5/kanji/7', '/#/level/N4/kanji/1', '/#/level/N3/kanji/1']) {
      await page.goto(`.${route}`)
      await page.locator('[data-testid="key-words"]').first().waitFor()
      const hits = await page.evaluate(() => {
        const bad: string[] = []
        for (const row of document.querySelectorAll('.kanji-row')) {
          const id = row.getAttribute('data-testid')
          const kw = row.querySelector('[data-testid="key-words"]')
          if (!kw) continue
          const rts = [...kw.querySelectorAll('rt')].map((rt) => ({ text: rt.textContent, r: rt.getBoundingClientRect() }))
          for (let i = 0; i < rts.length - 1; i++) {
            const a = rts[i]
            const b = rts[i + 1]
            if (Math.abs(a.r.top - b.r.top) < 10) {
              const gap = b.r.left - a.r.right
              if (gap < 4) bad.push(`${id}: ${a.text} / ${b.text} gap=${gap.toFixed(1)}px`)
            }
          }
        }
        return bad
      })
      collisions.push(...hits)
    }
    expect(collisions).toEqual([])
  })

  test('Stroke-order numbers are at least 12px and stay inside the SVG viewBox', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await start(page, { lang: 'en', reader: 'other' })
    await page.goto('./#/kanji/n5-k-010')
    await page.getByTestId('stroke-order').waitFor()
    const kanjiNums = await page.evaluate(() => {
      const svg = document.querySelector('[data-testid="stroke-order"] svg')!
      const sr = svg.getBoundingClientRect()
      return [...svg.querySelectorAll('text')].map((t) => {
        const tr = t.getBoundingClientRect()
        return {
          text: t.textContent,
          fontSize: parseFloat(getComputedStyle(t).fontSize),
          clipped: tr.left < sr.left || tr.right > sr.right || tr.top < sr.top || tr.bottom > sr.bottom,
        }
      })
    })
    expect(kanjiNums.length).toBeGreaterThan(0)
    for (const n of kanjiNums) {
      expect(n.fontSize, `kanji stroke ${n.text}`).toBeGreaterThanOrEqual(12)
      expect(n.clipped, `kanji stroke ${n.text} clipped`).toBe(false)
    }

    await page.goto('./#/kana')
    await page.getByTestId('kana-あ').click()
    await page.getByTestId('stroke-order').waitFor()
    const kanaSize = await page.locator('[data-testid="stroke-order"] svg text').first().evaluate((t) => parseFloat(getComputedStyle(t).fontSize))
    expect(kanaSize).toBeGreaterThanOrEqual(12)
  })

  test('Regression guards: dark-mode red contrast >= 4.5:1, 1024px Next clear, and 320px N1 patterns fit', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await start(page, { lang: 'en', reader: 'other', theme: 'dark' })
    await page.goto('./#/settings')
    const btnContrast = await page.locator('button.text-bad').evaluate((el) => {
      const parseRgb = (s: string) => s.match(/\d+/g)!.slice(0, 3).map(Number)
      const lum = ([r, g, b]: number[]) => {
        const [lr, lg, lb] = [r, g, b].map((v) => {
          const c = v / 255
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
      }
      const fg = lum(parseRgb(getComputedStyle(el).color))
      const bg = lum(parseRgb(getComputedStyle(el).backgroundColor))
      const [l1, l2] = fg > bg ? [fg, bg] : [bg, fg]
      return (l1 + 0.05) / (l2 + 0.05)
    })
    expect(btnContrast).toBeGreaterThanOrEqual(4.5)

    // Wrong answer dark contrast
    await page.goto('./#/practice/N5/vocab/1')
    await page.locator('[data-testid="option-0"], [data-testid="reading-input"]').first().waitFor()
    for (let i = 0; i < 6; i++) {
      const inp = page.getByTestId('reading-input')
      if (await inp.isVisible()) {
        await inp.fill('ん')
        await inp.press('Enter')
      } else {
        await page.getByTestId(`option-${i % 4}`).click()
      }
      if ((await page.getByTestId('feedback').getAttribute('data-correct')) === 'false') break
      const next = page.getByTestId('next')
      if (await next.isVisible()) await next.click()
    }
    const wrongContrast = await page.locator('.verdict[data-right="false"]').evaluate((el) => {
      const parseRgb = (s: string) => s.match(/\d+/g)!.slice(0, 3).map(Number)
      const lum = ([r, g, b]: number[]) => {
        const [lr, lg, lb] = [r, g, b].map((v) => {
          const c = v / 255
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
      }
      const fg = lum(parseRgb(getComputedStyle(el).color))
      let cur: HTMLElement | null = el as HTMLElement
      let bgStr = 'rgb(22, 24, 28)'
      while (cur) {
        const c = getComputedStyle(cur).backgroundColor
        if (c && !c.endsWith(', 0)') && c !== 'rgba(0, 0, 0, 0)') {
          bgStr = c
          break
        }
        cur = cur.parentElement
      }
      const bg = lum(parseRgb(bgStr))
      const [l1, l2] = fg > bg ? [fg, bg] : [bg, fg]
      return (l1 + 0.05) / (l2 + 0.05)
    })
    expect(wrongContrast).toBeGreaterThanOrEqual(4.5)

    // 1024px desktop Next button clear of feedback padding
    await page.setViewportSize({ width: 1024, height: 800 })
    const clear = await page.evaluate(() => {
      const fb = document.querySelector('.feedback')!
      const nx = document.querySelector('.stage-next')!
      return parseFloat(getComputedStyle(fb).paddingRight) >= nx.getBoundingClientRect().width
    })
    expect(clear).toBe(true)

    // 320px N1 long grammar patterns fit cleanly
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto('./#/level/N1/grammar/12')
    await page.locator('.pattern').first().waitFor()
    const patOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(patOverflow).toBeLessThanOrEqual(0)
  })
})
