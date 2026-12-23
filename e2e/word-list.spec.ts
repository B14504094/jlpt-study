import { expect, test, type Page } from '@playwright/test'
import { unfold } from './builder.ts'

// The full lists (單字表) of words, kanji and grammar and their print sheet: opening them from the Learn page and a
// level page, the filters, the sort orders, the hide switches, the print options, and the print stylesheet
// (checked with print media emulation: window.print is replaced by a recorder, the real dialog is not opened).
// Each flow runs on a phone and on a computer, in English (light) and Chinese (dark) and the other way round.

interface Setup {
  name: string
  width: number
  height: number
  lang: 'en' | 'zh-Hant'
  theme: 'light' | 'dark'
}

const SETUPS: Setup[] = [
  { name: '375 px English light', width: 375, height: 812, lang: 'en', theme: 'light' },
  { name: '375 px Chinese dark', width: 375, height: 812, lang: 'zh-Hant', theme: 'dark' },
  { name: '1280 px English dark', width: 1280, height: 800, lang: 'en', theme: 'dark' },
  { name: '1280 px Chinese light', width: 1280, height: 800, lang: 'zh-Hant', theme: 'light' },
]

async function start(page: Page, s: Setup, progress?: object) {
  await page.addInitScript(
    ({ lang, theme, progress }) => {
      if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang, theme }, version: 1 }))
      if (progress && !localStorage.getItem('jlpt.progress.v1')) localStorage.setItem('jlpt.progress.v1', JSON.stringify({ state: progress, version: 3 }))
      // Record the calls instead of opening the browser's print dialog.
      ;(window as unknown as { __prints: number }).__prints = 0
      window.print = () => {
        ;(window as unknown as { __prints: number }).__prints++
      }
    },
    { lang: s.lang, theme: s.theme, progress },
  )
  await page.setViewportSize({ width: s.width, height: s.height })
}

const prints = (page: Page) => page.evaluate(() => (window as unknown as { __prints: number }).__prints)
const rows = (page: Page) => page.getByTestId('list-row')

async function noSideways(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
}

/** The text of a column's cells in row order. */
const column = (page: Page, col: string) => page.$$eval(`[data-testid="list-row"] td[data-col="${col}"]`, (tds) => tds.map((td) => td.textContent?.trim() ?? ''))

for (const s of SETUPS) {
  test.describe(s.name, () => {
    test('opens from Learn and from a level page', { tag: s === SETUPS[0] ? '@live' : [] }, async ({ page }) => {
      await start(page, s)
      await page.goto('./#/learn')
      await page.getByTestId('list-link-vocab').click()
      await expect(page).toHaveURL(/#\/list\/vocab$/)
      await expect(page.getByTestId('list-table')).toBeVisible()
      await expect(page.getByTestId('list-level')).toHaveValue('all')
      expect(await rows(page).count()).toBeGreaterThan(50)
      await noSideways(page)

      await page.goto('./#/level/N5')
      await page.getByTestId('level-list-kanji').click()
      await expect(page).toHaveURL(/#\/list\/kanji\?level=N5$/)
      await expect(page.getByTestId('list-level')).toHaveValue('N5')
      await expect(page.locator('[data-testid="list-table"] th[data-col="strokes"]')).toBeVisible()
      expect(await page.$$eval('[data-testid="list-row"]', (rs) => rs.every((r) => r.getAttribute('data-id')?.startsWith('n5-k-')))).toBe(true)
      await noSideways(page)

      await page.goto('./#/level/N5')
      await page.getByTestId('level-list-grammar').click()
      await expect(page.locator('[data-testid="list-table"] th[data-col="formation"]')).toBeVisible()
      await expect(page.locator('[data-testid="list-table"] th[data-col="reading"]')).toHaveCount(0)
      await page.goto('./#/list/nonsense')
      await expect(page.getByTestId('list-table')).toHaveCount(0)
    })

    test('filters, sorts and searches', async ({ page }) => {
      await start(page, s, {
        cards: { 'n5-v-0017': { ef: 2.5, iv: 1, reps: 1, due: 0, lapses: 0 }, 'n5-v-0028': { ef: 2.5, iv: 0, reps: 0, due: 0, lapses: 1 } },
        mistakes: { 'n5-v-0028': { n: 1, at: 1 } },
      })
      await page.goto('./#/list/vocab?level=N5')
      const count = page.getByTestId('list-count')
      await unfold(page, 'list-filters')
      await expect(page.getByTestId('list-table')).toBeVisible()

      // A ✓ only on a learned word; Mistakes lists the other one.
      await page.getByTestId('list-status').selectOption('learned')
      await expect(rows(page)).toHaveCount(1)
      await expect(rows(page).first()).toContainText('あそこ')
      await expect(rows(page).first().locator('td[data-col="done"]')).toContainText('✓')
      await page.getByTestId('list-status').selectOption('mistakes')
      await expect(rows(page)).toHaveCount(1)
      await expect(rows(page).first()).toContainText('あなた')
      await expect(rows(page).first().locator('td[data-col="done"]')).toHaveText('')
      await page.getByTestId('list-status').selectOption('notLearned')
      await expect(rows(page).filter({ hasText: 'あそこ' })).toHaveCount(0)
      await page.getByTestId('list-status').selectOption('all')

      // Lesson range.
      const total = await rows(page).count()
      await page.getByTestId('list-from').selectOption('2')
      await page.getByTestId('list-to').selectOption('2')
      const lessons = await column(page, 'lesson')
      expect(lessons.length).toBeGreaterThan(0)
      expect(lessons.length).toBeLessThan(total)
      expect(lessons.every((l) => l === '2')).toBe(true)
      await page.getByTestId('list-from').selectOption('')
      await page.getByTestId('list-to').selectOption('')

      // Part of speech: verbs show a group, i-adjectives an adjective type.
      await page.getByTestId('list-pos').selectOption('verb')
      const groups = await column(page, 'class')
      expect(groups.length).toBeGreaterThan(10)
      expect(groups.every((g) => g.length > 0)).toBe(true)
      await page.getByTestId('list-pos').selectOption('adj-i')
      expect((await column(page, 'class')).every((g) => /[いi]/.test(g))).toBe(true)
      await page.getByTestId('list-pos').selectOption('all')

      // Search: word, reading, romaji, meaning.
      for (const q of ['食べる', 'たべる', 'taberu', s.lang === 'en' ? 'to eat' : '吃']) {
        await page.getByTestId('list-search').fill(q)
        await expect(rows(page).filter({ hasText: '食べる' }).first()).toBeVisible()
        expect(await rows(page).count()).toBeLessThan(20)
      }
      await page.getByTestId('list-search').fill('qqqqqq')
      await expect(page.getByTestId('list-empty')).toBeVisible()
      await expect(page.getByTestId('list-table')).toHaveCount(0)
      await page.getByTestId('list-search').fill('')

      // Sort by reading: あいうえお order.
      await page.getByTestId('list-sort').selectOption('reading')
      const readings = await column(page, 'reading')
      const ordered = await page.evaluate((r) => r.every((x, i) => i === 0 || new Intl.Collator('ja').compare(r[i - 1], x) <= 0), readings)
      expect(ordered).toBe(true)
      expect(readings[0].startsWith('あ')).toBe(true)
      await page.getByTestId('list-sort').selectOption('lesson')
      const byLesson = (await column(page, 'lesson')).map(Number)
      expect(byLesson.every((n, i) => i === 0 || byLesson[i - 1] <= n || Number.isNaN(n))).toBe(true)
      await expect(count).toContainText(s.lang === 'en' ? 'Showing' : '顯示')
      await noSideways(page)
    })

    // The same for kanji and grammar, over every level.
    for (const k of [
      { kind: 'kanji', learned: ['n5-k-001', '日'], missed: 'n3-k-001', queries: ['食', 'しょく', 'shoku', s.lang === 'en' ? 'eat' : '吃'], finds: '食', key: 'on', min: 1500 },
      { kind: 'grammar', learned: ['n5-g-001', 'です'], missed: 'n1-g-001', queries: ['てください', s.lang === 'en' ? 'please' : '請'], finds: 'てください', key: 'formation', min: 500 },
    ]) {
      test(`${k.kind}: filters, sorts, searches and marks over every level`, async ({ page }) => {
        await start(page, s, {
          cards: { [k.learned[0]]: { ef: 2.5, iv: 1, reps: 1, due: 0, lapses: 0 }, [k.missed]: { ef: 2.5, iv: 0, reps: 0, due: 0, lapses: 1 } },
          mistakes: { [k.missed]: { n: 1, at: 1 } },
        })
        await page.goto(`./#/list/${k.kind}`)
        await expect(rows(page)).toHaveCount(200)
        await unfold(page, 'list-filters')
        await expect(page.getByTestId('list-pos')).toHaveCount(0)
        const total = async () => Math.max(...(await page.getByTestId('list-count').innerText()).match(/\d+/g)!.map(Number))
        const all = await total()
        expect(all).toBeGreaterThan(k.min)
        for (const col of ['head', 'meaning', 'lesson', 'level']) expect((await column(page, col)).every((x) => x.length > 0), col).toBe(true)
        expect((await column(page, k.key)).some((x) => x.length > 0)).toBe(true)

        // ✓ only on the learned one; Mistakes lists the other.
        await page.getByTestId('list-status').selectOption('learned')
        await expect(rows(page)).toHaveCount(1)
        await expect(rows(page).first()).toHaveAttribute('data-id', k.learned[0])
        await expect(rows(page).first()).toContainText(k.learned[1])
        await expect(rows(page).first().locator('td[data-col="done"]')).toContainText('✓')
        await page.getByTestId('list-status').selectOption('mistakes')
        await expect(rows(page)).toHaveCount(1)
        await expect(rows(page).first()).toHaveAttribute('data-id', k.missed)
        await expect(rows(page).first().locator('td[data-col="done"]')).toHaveText('')
        await page.getByTestId('list-status').selectOption('notLearned')
        expect(await total()).toBe(all - 1)
        await page.getByTestId('list-status').selectOption('all')

        // Lesson range, then one level.
        await page.getByTestId('list-from').selectOption('2')
        await page.getByTestId('list-to').selectOption('2')
        expect(new Set(await column(page, 'lesson'))).toEqual(new Set(['2']))
        expect(new Set(await column(page, 'level'))).toEqual(new Set(['N5', 'N4', 'N3', 'N2', 'N1']))
        await page.getByTestId('list-level').selectOption('N3')
        await expect(page.locator('th[data-col="level"]')).toBeHidden()
        expect(await page.$$eval('[data-testid="list-row"]', (rs) => rs.every((r) => r.getAttribute('data-id')?.startsWith('n3-')))).toBe(true)
        await page.getByTestId('list-level').selectOption('all')
        await expect.poll(total).toBe(all)

        for (const q of k.queries) {
          await page.getByTestId('list-search').fill(q)
          await expect(page.locator('td[data-col="head"]').filter({ hasText: k.finds }).first(), q).toBeVisible()
          expect(await total(), q).toBeLessThan(all / 4)
        }
        await page.getByTestId('list-search').fill('')

        await page.getByTestId('list-sort').selectOption('level')
        const byLevel = await column(page, 'level')
        expect(byLevel).toEqual([...byLevel].sort((a, b) => b.localeCompare(a)))
        await page.getByTestId('list-sort').selectOption('reading')
        // Every level mixed, in あいうえお order.
        expect(new Set(await column(page, 'level')).size).toBe(5)

        // The sheet has every row.
        await page.getByTestId('list-print').click()
        await page.getByTestId('print-go').click()
        expect(await prints(page)).toBe(1)
        await expect(rows(page)).toHaveCount(all)
        await noSideways(page)
      })
    }

    // On a phone seven columns stood side by side: the words ran down the page, one kana a line, and the last
    // column was cut off.
    test('no word is cut in two, and nothing is off the side of the screen', async ({ page }) => {
      await start(page, s)
      for (const width of s.width < 640 ? [360, s.width] : [768, s.width])
        for (const kind of ['vocab', 'kanji', 'grammar'] as const) {
          await page.setViewportSize({ width, height: s.height })
          await page.goto(`./#/list/${kind}?level=N5`)
          await expect(rows(page).first()).toBeVisible()
          await expect(page.getByTestId('list-table')).toHaveAttribute('data-kind', kind)
          // Every word, reading and pattern on one line; only the parts of a long row stand on lines of their own.
          const cut = await page.$$eval('[data-testid="list-row"] td:is([data-col="head"], [data-col="reading"], [data-col="on"], [data-col="kun"]) [lang="ja"]', (els) =>
            els.flatMap((el) => {
              const chars: { c: string; top: number }[] = []
              const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
              for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null)
                for (let i = 0; i < n.length; i++) {
                  const r = document.createRange()
                  r.setStart(n, i)
                  r.setEnd(n, i + 1)
                  chars.push({ c: n.data[i], top: Math.round(r.getBoundingClientRect().top) })
                }
              const words: (typeof chars)[] = [[]]
              for (const x of chars) if ('、／'.includes(x.c)) words.push([]); else words[words.length - 1].push(x)
              return words.filter((w) => w.length <= 12 && new Set(w.map((x) => x.top)).size > 1).map((w) => w.map((x) => x.c).join(''))
            }),
          )
          expect(cut, `${kind} at ${width}`).toEqual([])
          expect(await page.getByTestId('list-table-wrap').evaluate((e) => e.scrollWidth - e.clientWidth), `${kind} at ${width}`).toBeLessThanOrEqual(1)
          await noSideways(page)
        }
    })

    test('hides the readings and the meanings for a self-test', async ({ page }) => {
      await start(page, s)
      await page.goto('./#/list/vocab?level=N5')
      await expect(page.getByTestId('list-table')).toBeVisible()
      expect((await column(page, 'reading')).some((x) => x.length > 0)).toBe(true)

      await unfold(page, 'list-filters')
      await page.getByTestId('list-hide-reading').check()
      const readings = await column(page, 'reading')
      expect(readings.length).toBeGreaterThan(50)
      expect(readings.every((x) => x === '')).toBe(true)
      // The column stays, so the answers can be written under its heading.
      await expect(page.locator('th[data-col="reading"]')).toBeVisible()
      expect((await column(page, 'meaning')).some((x) => x.length > 0)).toBe(true)

      await page.getByTestId('list-hide-meaning').check()
      expect((await column(page, 'meaning')).every((x) => x === '')).toBe(true)
      await expect(page.locator('th[data-col="meaning"]')).toBeVisible()
      expect((await column(page, 'head')).every((x) => x.length > 0)).toBe(true)
      await page.getByTestId('list-hide-reading').uncheck()
      await page.getByTestId('list-hide-meaning').uncheck()
      expect((await column(page, 'meaning')).some((x) => x.length > 0)).toBe(true)

      // Kanji: both readings go; grammar has no reading to hide.
      await page.getByRole('radio', { name: s.lang === 'en' ? 'Kanji' : '漢字' }).click()
      await unfold(page, 'list-filters')
      await page.getByTestId('list-hide-reading').check()
      expect((await column(page, 'on')).every((x) => x === '')).toBe(true)
      expect((await column(page, 'kun')).every((x) => x === '')).toBe(true)
      await page.getByRole('radio', { name: s.lang === 'en' ? 'Grammar' : '文法' }).click()
      await expect(page.getByTestId('list-hide-reading')).toHaveCount(0)
    })

    test('the print options and the print call', async ({ page }) => {
      await start(page, s)
      await page.goto('./#/list/vocab?level=N5')
      await expect(page.getByTestId('list-table')).toBeVisible()
      await page.getByTestId('list-print').click()
      const options = page.getByTestId('list-print-options')
      await expect(options).toBeVisible()
      await expect(page.getByTestId('print-compact')).not.toBeChecked()
      await expect(page.getByTestId('print-hide-meanings')).not.toBeChecked()
      await expect(page.getByTestId('print-col-reading')).toBeChecked()
      await expect(page.getByTestId('print-col-class')).not.toBeChecked()
      await expect(page.getByTestId('print-col-head')).toHaveCount(0)
      await expect(page.getByTestId('print-tip')).toContainText(s.lang === 'en' ? 'Share' : '分享')
      await expect(page.getByTestId('list-print')).toHaveText(s.lang === 'en' ? 'Print / Save as PDF' : '列印 / 存成 PDF')
      await noSideways(page)
      expect(await prints(page)).toBe(0)
      await page.getByTestId('print-go').click()
      expect(await prints(page)).toBe(1)
    })

    test('print stylesheet: a clean black-on-white A4 sheet', async ({ page }) => {
      await start(page, s)
      await page.goto('./#/list/vocab?level=N5')
      await expect(page.getByTestId('list-table')).toBeVisible()
      await page.getByTestId('list-print').click()
      await page.getByTestId('print-go').click()
      expect(await prints(page)).toBe(1)

      await page.emulateMedia({ media: 'print' })
      // No navigation, header bar, buttons or filters.
      for (const sel of ['header', 'nav', 'aside', 'h1', 'button', 'select', 'input', '[data-testid="list-print-options"]', '[data-testid="list-count"]']) {
        const all = page.locator(sel)
        for (let i = 0; i < (await all.count()); i++) await expect(all.nth(i)).toBeHidden()
      }
      await expect(page.getByTestId('list-table')).toBeVisible()
      await expect(page.getByTestId('list-print-title')).toBeVisible()
      await expect(page.getByTestId('list-print-title')).toHaveText(s.lang === 'en' ? 'Word list' : '單字表')
      await expect(page.getByTestId('list-print-level')).toHaveText(s.lang === 'en' ? 'Level: N5' : '級別：N5')
      await expect(page.getByTestId('list-print-date')).toBeVisible()
      await expect(page.getByTestId('list-print-date')).toContainText(String(new Date().getFullYear()))

      // The heading repeats on every page; no row is split; scrolling boxes would cut the table at the page edge.
      await expect(page.locator('thead')).toHaveCSS('display', 'table-header-group')
      const row = rows(page).first()
      expect(['avoid', 'avoid-page']).toContain(await row.evaluate((el) => getComputedStyle(el).breakInside))
      await expect(page.getByTestId('list-table-wrap')).toHaveCSS('overflow-x', 'visible')

      // Black on white, also in dark mode.
      await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
      await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
      const colours = await page.$$eval('[data-testid="list-sheet"] *', (els) =>
        els.filter((e) => e.textContent && getComputedStyle(e).display !== 'none').map((e) => getComputedStyle(e).color),
      )
      expect(colours.length).toBeGreaterThan(100)
      expect(new Set(colours)).toEqual(new Set(['rgb(0, 0, 0)']))
      const fills = await page.$$eval('[data-testid="list-sheet"], [data-testid="list-sheet"] *', (els) => els.map((e) => getComputedStyle(e).backgroundColor))
      expect(fills.every((c) => c === 'rgba(0, 0, 0, 0)' || c === 'rgb(255, 255, 255)')).toBe(true)

      // Page numbers: a CSS @page margin box (Chromium draws it; other browsers use their own header and footer).
      const pageRule = await page.evaluate(() => {
        for (const sheet of Array.from(document.styleSheets))
          for (const rule of Array.from(sheet.cssRules)) if (rule instanceof CSSPageRule && rule.cssText.includes('counter(page)')) return rule.cssText
        return ''
      })
      expect(pageRule).toMatch(/size: a4/i)
      if (s.width === 1280) await noSideways(page)
    })

    test('print: the page width is the sheet, not the page grid', async ({ page }) => {
      await start(page, s)
      await page.goto('./#/list/vocab?level=N5')
      await expect(page.getByTestId('list-table')).toBeVisible()
      await page.emulateMedia({ media: 'print' })
      const box = await page.getByTestId('list-table').boundingBox()
      const sheet = await page.getByTestId('list-print-head').boundingBox()
      expect(box!.width).toBeGreaterThan(Math.min(s.width, 700) * 0.85)
      expect(Math.abs(box!.x - sheet!.x)).toBeLessThan(2)
    })

    test('print columns: chosen columns, a test sheet and the compact layout', async ({ page }) => {
      await start(page, s)
      await page.goto('./#/list/vocab?level=N5')
      await expect(page.getByTestId('list-table')).toBeVisible()
      await page.getByTestId('list-print').click()
      await page.getByTestId('print-col-pos').uncheck()
      await page.getByTestId('print-col-class').check()
      await page.getByTestId('print-hide-meanings').check()

      // The screen keeps its columns; only the sheet changes.
      await expect(page.locator('th[data-col="pos"]')).toBeVisible()
      await expect(page.locator('th[data-col="class"]')).toBeVisible()
      await page.emulateMedia({ media: 'print' })
      await expect(page.locator('th[data-col="pos"]')).toBeHidden()
      await expect(page.locator('th[data-col="class"]')).toBeVisible()
      await expect(page.locator('th[data-col="reading"]')).toBeVisible()
      await expect(page.locator('th[data-col="meaning"]')).toBeVisible()
      expect((await column(page, 'meaning')).every((x) => x === '')).toBe(true)
      expect((await column(page, 'reading')).some((x) => x.length > 0)).toBe(true)
      await page.emulateMedia({ media: 'screen' })

      // Compact: two entries a row, rows still whole, one heading group per entry.
      await page.getByTestId('print-hide-meanings').uncheck()
      await page.getByTestId('print-compact').check()
      await page.getByTestId('print-go').click()
      expect(await prints(page)).toBe(1)
      await page.emulateMedia({ media: 'print' })
      await expect(page.locator('table.list-compact')).toHaveCount(1)
      const per = await page.$$eval('thead th', (ths) => ths.filter((th) => getComputedStyle(th).display !== 'none').length)
      const firstRow = await rows(page)
        .first()
        .evaluate((tr) => Array.from(tr.querySelectorAll('td')).filter((td) => getComputedStyle(td).display !== 'none').length)
      expect(per).toBe(firstRow)
      expect(per % 2).toBe(0)
      expect(per).toBe(2 * 5) // word, reading, meaning, group, lesson on each side
      await expect(rows(page).first()).toHaveCSS('break-inside', 'avoid')
      await expect(page.locator('thead')).toHaveCSS('display', 'table-header-group')
      await expect(page.locator('.list-gap').first()).toHaveCSS('border-left-style', 'solid')
      const total = await page.evaluate(() => document.querySelectorAll('td[data-col="head"]:not(:empty)').length)
      expect(total).toBeGreaterThan(600)

      // The browser says it has printed: back to the normal table.
      await page.emulateMedia({ media: 'screen' })
      await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
      await expect(page.locator('table.list-compact')).toHaveCount(0)
    })

    // A desktop browser: a phone emulation would widen the page to fit the table.
    test.describe('A4', () => {
      test.use({ isMobile: false, hasTouch: false })
      test('the sheets fit the A4 page width, compact or not', async ({ page }) => {
      // The sheet is laid out at the paper's printable width (A4 less 12 mm margins is about 703 CSS px), whatever the screen is.
      await start(page, { ...s, width: 703, height: 1123 })
      await page.goto('./#/list/vocab?level=N5')
      await expect(page.getByTestId('list-table')).toBeVisible()
      await page.getByTestId('list-print').click()
      await page.getByTestId('print-col-class').check()
      await page.getByTestId('print-compact').check()
      await page.getByTestId('print-go').click()
      await page.emulateMedia({ media: 'print' })
      const fits = () =>
        page.evaluate(() => {
          const r = document.querySelector('[data-testid="list-table"]')!.getBoundingClientRect()
          return { right: r.right, scroll: document.documentElement.scrollWidth, width: window.innerWidth }
        })
      const compact = await fits()
      expect(compact.right).toBeLessThanOrEqual(compact.width)
      expect(compact.scroll).toBeLessThanOrEqual(compact.width + 1)
      await page.emulateMedia({ media: 'screen' })
      await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
      await page.getByTestId('print-compact').uncheck()
      await page.emulateMedia({ media: 'print' })
      const plain = await fits()
      expect(plain.right).toBeLessThanOrEqual(plain.width)
      expect(plain.scroll).toBeLessThanOrEqual(plain.width + 1)
      })
    })

    test('printing draws every row, the screen only the first ones', async ({ page }) => {
      await start(page, s)
      await page.goto('./#/list/vocab')
      await expect(page.getByTestId('list-table')).toBeVisible()
      await expect(rows(page)).toHaveCount(200)
      await page.getByTestId('list-more').click()
      await expect(rows(page)).toHaveCount(400)
      await page.getByTestId('list-print').click()
      await page.getByTestId('print-go').click()
      expect(await prints(page)).toBe(1)
      const shown = Number((await page.getByTestId('list-count').innerText()).match(/\d+/g)![0])
      expect(shown).toBeGreaterThan(5000)
      await expect(rows(page)).toHaveCount(shown)
      await expect(page.getByTestId('list-more')).toHaveCount(0)
      await page.emulateMedia({ media: 'print' })
      await expect(page.getByTestId('list-print-level')).toHaveText(s.lang === 'en' ? 'Level: all' : '級別：全部')
    })

    test('kanji and grammar sheets', async ({ page }) => {
      await start(page, s)
      for (const [kind, head, cols] of [
        ['kanji', 'one', ['head', 'on', 'kun', 'meaning', 'strokes', 'lesson']],
        ['grammar', '', ['head', 'formation', 'meaning', 'lesson']],
      ] as const) {
        await page.goto(`./#/list/${kind}?level=N5`)
        await expect(page.getByTestId('list-table')).toBeVisible()
        await page.getByTestId('list-print').click()
        await page.getByTestId('print-go').click()
        await page.emulateMedia({ media: 'print' })
        const shownCols = await page.$$eval('thead th', (ths) => ths.filter((th) => getComputedStyle(th).display !== 'none').map((th) => th.getAttribute('data-col')))
        expect(shownCols).toEqual(cols)
        await expect(rows(page).first()).toHaveCSS('break-inside', 'avoid')
        if (head) expect((await column(page, 'meaning')).join(' ')).toContain(s.lang === 'en' ? head : '一')
        await page.emulateMedia({ media: 'screen' })
      }
    })
  })
}

test('a one-level list loads only that level; all levels loads the rest, keeping the filters', { tag: '@live' }, async ({ page }) => {
  await start(page, SETUPS[0])
  const data: string[] = []
  page.on('request', (r) => {
    const m = r.url().match(/\/assets\/(n[1-5])\/[^/]*\.js$/)
    if (m) data.push(m[1])
  })
  await page.goto('./#/list/vocab?level=N5')
  await expect(page.getByTestId('list-table')).toBeVisible()
  await page.waitForLoadState('networkidle')
  // Every level's data is several MB: only N5's is fetched.
  expect(new Set(data)).toEqual(new Set(['n5']))
  await page.getByTestId('list-search').fill('た')
  const n5 = Number((await page.getByTestId('list-count').innerText()).match(/of (\d+)/)![1])
  await page.getByTestId('list-level').selectOption('all')
  await expect(page.getByTestId('list-count')).not.toHaveText(new RegExp(`of ${n5}$`))
  expect(new Set(data)).toEqual(new Set(['n5', 'n4', 'n3', 'n2', 'n1']))
  await expect(page.getByTestId('list-search')).toHaveValue('た')
})
