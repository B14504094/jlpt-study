import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import zh from '../src/i18n/zh-Hant.json' with { type: 'json' }

// Home, the study path, lessons and word pages: one clear next step, the path as one line that writes a text,
// lessons with pattern, meaning, 接續 and two examples, and nothing empty or shown twice.

const DAY = Math.floor(Date.now() / 86_400_000)
const card = (due: number) => ({ ef: 2.5, iv: 6, reps: 2, due: DAY + due, lapses: 0 })
type Start = { lang?: 'en' | 'zh-Hant'; reader?: 'chinese' | 'other'; theme?: 'light' | 'dark'; progress?: object; settings?: object }
const start = (page: Page, { lang = 'zh-Hant', reader = 'other', theme = 'light', progress, settings = {} }: Start = {}) =>
  page.addInitScript(
    ({ state, progress }) => {
      if (localStorage.getItem('jlpt.settings.v1')) return
      localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state, version: 1 }))
      if (progress) localStorage.setItem('jlpt.progress.v1', JSON.stringify({ state: progress, version: 5 }))
    },
    { state: { lang, reader, theme, ...settings }, progress },
  )
/** Kana done, pronunciation skipped: the next step is the third of four, and the first line reads 私の毎日. */
const TWO_STEPS = { done: { kana: { at: 1 } }, skipped: { 'N5:topic:pronunciation': 1 } }

/** Filled buttons on the screen: the main actions. */
const mainActions = (page: Page) =>
  page.locator('main a, main button').evaluateAll((els) => {
    const probe = document.body.appendChild(Object.assign(document.createElement('i'), { style: 'background: var(--color-act)' }))
    const act = getComputedStyle(probe).backgroundColor
    probe.remove()
    return els.filter((e) => e.checkVisibility() && getComputedStyle(e).backgroundColor === act).map((e) => e.textContent!.trim())
  })
const bottom = async (page: Page, id: string) => page.getByTestId(id).evaluate((e) => e.getBoundingClientRect().bottom + scrollY)

test.describe('Home', () => {
  test('a new learner: one main button, the first stage of the sheet, and no zeros', { tag: '@live' }, async ({ page }) => {
    await start(page)
    await page.goto('./#/')
    await expect(page.getByTestId('next-step')).toHaveText(zh['home.go.lesson'])
    await expect(page.getByTestId('next-step')).toHaveAttribute('href', '#/kana')
    expect(await mainActions(page)).toEqual([zh['home.go.lesson']])
    await expect(page.locator('[data-testid^="stat-"]')).toHaveCount(0)
    await expect(page.getByTestId('resume-card')).toHaveCount(0)
    // One line of the text, still blank but for the step to do now.
    await expect(page.getByTestId('sheet')).toHaveCount(1)
    await expect(page.locator('.sheet .sq-ch')).toHaveCount(0)
    expect(await page.locator('.sheet .ink-now').count()).toBeGreaterThan(0)
    // The five levels are one row.
    const tops = await page.locator('[data-testid^="level-N"]').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)))
    expect(tops).toHaveLength(5)
    expect(new Set(tops).size).toBe(1)
  })

  test('the next step comes first, then the reviews that are due; what is learned is counted', async ({ page }) => {
    await start(page, { lang: 'en', progress: { ...TWO_STEPS, cards: { 'n5-v-0001': card(0), 'n5-v-0002': card(-1), 'n5-v-0003': card(4) } } })
    await page.goto('./#/')
    await expect(page.getByTestId('stat-due')).toContainText('2')
    expect(await bottom(page, 'next-step')).toBeLessThan(await bottom(page, 'stat-due'))
    expect(await mainActions(page)).toEqual([en['home.go.lesson']])
    await expect(page.getByTestId('stat-words')).toContainText('3 words')
    await expect(page.getByTestId('stat-grammar')).toHaveCount(0)
    await expect(page.getByTestId('stat-streak')).toHaveCount(0)
    // Done and skipped steps beside the one to do now.
    const near = page.locator('.home-list')
    await expect(near).toContainText(en['path.skipped'])
    await expect(near.locator('.near-now')).toContainText('Sentence basics')
  })

  test('the sheet: done is ink, skipped is lighter ink, now is outlined, the rest is blank', async ({ page }) => {
    await start(page, { progress: TWO_STEPS })
    await page.goto('./#/')
    const sheet = page.getByTestId('sheet')
    await expect(sheet.locator('.sq-ch')).toHaveText(['私', 'の'])
    await expect(sheet.locator('.sq-rt')).toHaveText(['わたし'])
    await expect(sheet.locator('.ink-now')).toHaveCount(1)
    await expect(sheet.locator('.ink-todo')).toHaveCount(1)
    const color = (n: number) => sheet.locator('.sq-ch').nth(n).evaluate((e) => getComputedStyle(e).color)
    expect(await color(1)).not.toBe(await color(0))
    // Read out as text, not square by square.
    await expect(page.locator('.home-next .sr-only').first()).toContainText('私の…')
    await expect(sheet).toHaveAttribute('aria-hidden', 'true')
  })
})

test.describe('the path', () => {
  test('one line in order: the current stage is open, each step is done, skipped, now or next', async ({ page }) => {
    await start(page, { progress: TWO_STEPS })
    await page.goto('./#/path/N5')
    await expect(page.getByTestId('stage-toggle-start')).toHaveAttribute('aria-expanded', 'true')
    await expect(page.locator('[data-testid^="stage-toggle-"][aria-expanded="true"]')).toHaveCount(1)
    await expect(page.getByTestId('step-topic:pronunciation')).toContainText(zh['path.skipped'])
    await expect(page.getByTestId('step-topic:sentence-basics')).toContainText(zh['path.now'])
    await expect(page.getByTestId('step-guide')).toContainText(zh['path.next'])
    // The marks stand under each other, on the line.
    const marks = await page.locator('.stage-mark, .step-mark').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top } }))
    expect(Math.max(...marks.map((m) => m.x)) - Math.min(...marks.map((m) => m.x))).toBeLessThanOrEqual(1)
    expect(marks.map((m) => m.y)).toEqual([...marks.map((m) => m.y)].sort((a, b) => a - b))
    expect(await mainActions(page)).toHaveLength(1)
    await expect(page.getByTestId('path-next')).toHaveAttribute('href', '#/topic/sentence-basics?level=N5')
  })

  test('Skip waits in a menu that the keyboard opens, uses and closes', { tag: '@live' }, async ({ page }) => {
    await start(page)
    await page.goto('./#/path/N5')
    const menu = page.getByTestId('menu-kana')
    await expect(menu).toHaveAccessibleName(zh['path.menu'])
    await expect(page.getByTestId('skip-kana')).toHaveCount(0)
    await menu.focus()
    await page.keyboard.press('Enter')
    await expect(menu).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByTestId('skip-kana')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('skip-kana')).toHaveCount(0)
    await expect(menu).toBeFocused()
    // A press elsewhere closes it and does nothing else.
    await menu.click()
    await page.locator('main h1').click()
    await expect(page.getByTestId('skip-kana')).toHaveCount(0)
    await expect(page.getByTestId('step-kana')).toHaveAttribute('data-complete', 'false')
    await menu.focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Tab')
    await expect(page.getByTestId('skip-kana')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('step-kana')).toHaveAttribute('data-skipped', 'true')
  })

  test('the whole text: in its stages on a phone, on one sheet beside the line on a computer', async ({ page }) => {
    await start(page, { progress: TWO_STEPS })
    await page.setViewportSize({ width: 390, height: 664 })
    await page.goto('./#/path/N5')
    await expect(page.locator('.path-sheet')).toBeHidden()
    await expect(page.getByTestId('stage-start').getByTestId('sheet')).toBeVisible()
    await page.setViewportSize({ width: 1280, height: 800 })
    await expect(page.locator('.path-sheet').getByTestId('sheet')).toBeVisible()
    await expect(page.locator('[data-testid="sheet"]:visible')).toHaveCount(1)
    await expect(page.locator('.path-sheet .sq-ch')).toHaveText(['私', 'の'])
    const line = await page.getByTestId('stage-start').boundingBox()
    const sheet = await page.locator('.path-sheet').boundingBox()
    expect(sheet!.x).toBeGreaterThan(line!.x + line!.width)
  })
})

test.describe('lessons', () => {
  test('grammar: each point has its pattern, meaning, 接續 and two examples; the rest is under More', { tag: '@live' }, async ({ page }) => {
    await start(page)
    await page.goto('./#/level/N5/grammar/2')
    const points = page.getByTestId('point')
    await expect(points).toHaveCount(6)
    for (const p of await points.all()) {
      await expect(p.getByTestId('pattern')).toBeVisible()
      await expect(p.locator('.entry-mean')).toHaveText(/\S/)
      await expect(p.locator('.entry-form dt')).toHaveText(zh['grammar.formation'])
      await expect(p.locator('.entry-form dd')).toHaveText(/\S/)
      await expect(p.locator('.entry-ex:visible')).toHaveCount(2)
      await expect(p.getByText(zh['grammar.explanation'], { exact: true })).toBeHidden()
    }
    const first = points.first()
    await first.getByTestId('more').locator('summary').click()
    await expect(first.getByText(zh['grammar.explanation'], { exact: true })).toBeVisible()
    await expect(first.getByText(zh['grammar.notes'], { exact: true })).toBeVisible()
    expect(await first.locator('.entry-ex:visible').count()).toBeGreaterThan(2)
    await first.getByTestId('point-link').click()
    await expect(page.getByTestId('grammar-page')).toBeVisible()
  })

  for (const [name, route, prev, next] of [
    ['vocabulary', 'level/N5/vocab/2', '第 1 課', '第 3 課'],
    ['grammar', 'level/N5/grammar/2', '基本句型', '～形'],
    ['kanji', 'level/N5/kanji/2', '第 1 課', '第 3 課'],
    ['conjugation', 'level/N5/conjugation/masu', '動詞的分類', '形容詞'],
    ['topic', 'topic/particles?level=N5', '', ''],
  ] as const)
    test(`${name}: one main button at the end, then the lessons before and after by name`, async ({ page }) => {
      await start(page)
      await page.goto(`./#/${route}`)
      const nav = page.locator('.lesson-nav')
      await expect(nav.getByTestId('prev-lesson')).toBeVisible()
      await expect(nav.getByTestId('next-lesson')).toBeVisible()
      if (prev && name !== 'grammar') {
        await expect(nav.getByTestId('prev-lesson')).toContainText(prev)
        await expect(nav.getByTestId('next-lesson')).toContainText(next)
      }
      expect(await mainActions(page)).toHaveLength(name === 'topic' ? 2 : 1) // a topic also marks the level it shows
      const [end, links, rest] = await page.evaluate(() => {
        const at = (s: string) => document.querySelector(s)!.getBoundingClientRect()
        return [at('.lesson-end').bottom, at('.lesson-nav').top, Math.max(...[...document.querySelectorAll('main .entry, main .page-part, main .kanji-row')].map((e) => e.getBoundingClientRect().bottom))]
      })
      expect(links).toBeGreaterThanOrEqual(end)
      expect(end).toBeGreaterThan(rest)
      // Next opens the next lesson, and its "previous" leads back.
      const here = new URL(page.url()).hash
      await nav.getByTestId('next-lesson').click()
      await expect(page).not.toHaveURL(new RegExp(`${here.replace(/[?]/g, '\\?')}$`))
      await expect(page.locator('.lesson-nav').getByTestId('prev-lesson')).toHaveAttribute('href', here)
    })

  test('the steps of kanji that differ from Chinese lead to each other', async ({ page }) => {
    await start(page, { reader: 'chinese' })
    await page.goto('./#/level/N3/kanji/1?to=4')
    await expect(page.getByTestId('prev-lesson')).toHaveCount(0)
    await expect(page.getByTestId('next-lesson')).toHaveAttribute('href', '#/level/N3/kanji/5?to=9')
    await page.getByTestId('next-lesson').click()
    await expect(page.getByTestId('prev-lesson')).toHaveAttribute('href', '#/level/N3/kanji/1?to=4')
  })
})

test.describe('word pages', () => {
  test('a noun: headword, reading, meaning and example, each once, and no empty section', async ({ page }) => {
    await start(page)
    await page.goto('./#/word/n5-v-0166')
    const word = page.getByTestId('word-page')
    await expect(word.locator('h1 .sq-ch')).toHaveText(['学', '校'])
    await expect(word.locator('h1 .sq-rt')).toHaveText(['がっこう'])
    // The headword stands once outside its sentence, the meaning once.
    expect(await word.evaluate((e) => [...e.querySelectorAll('.entry-mean')].map((x) => x.textContent))).toEqual(['學校'])
    await expect(word.locator('.entry-ex')).toHaveCount(1)
    await expect(word.locator('.entry-ex')).toContainText('学校')
    await expect(page.getByTestId('word-forms')).toHaveCount(0)
    await expect(word.locator('section')).toHaveCount(0)
    expect(await mainActions(page)).toEqual([zh['lesson.practice']])
    await expect(page).toHaveTitle(/^学校 /)
  })

  test('the headword\'s speaker stands beside it on a computer, at the edge on a phone', async ({ page }) => {
    await start(page)
    for (const [width, id] of [[1440, 'n5-v-0166'], [1440, 'n1-v-0583'], [768, 'n5-v-0390'], [390, 'n5-v-0166'], [360, 'n1-v-0583']] as const) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto(`./#/word/${id}`)
      await expect(page.locator('main h1 .sheet-line'), 'a headword never breaks').toHaveCount(1)
      const word = (await page.locator('main h1 .sheet').boundingBox())!
      const speaker = (await page.locator('main h1 + button').boundingBox())!
      const gap = speaker.x - (word.x + word.width)
      if (width > 640) expect(gap, `${id} ${width}`).toBeLessThan(24)
      else expect(Math.abs(speaker.x + speaker.width - width), `${id} ${width}`).toBeLessThan(16)
      expect(gap).toBeGreaterThanOrEqual(0)
    }
  })

  test('a verb also has its forms, each on one line, and still one main button', async ({ page }) => {
    await start(page, { lang: 'en' })
    await page.setViewportSize({ width: 360, height: 640 })
    // トレーニングしなかった may break once, before its ending; 食べさせられる stays whole.
    for (const id of ['n5-v-0390', 'n5-v-0317', 'n1-v-0583', 'n3-v-1620', 'n2-v-1602']) {
      await page.goto(`./#/word/${id}`)
      await expect(page.getByTestId('conj-table')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth), id).toBeLessThanOrEqual(360)
      const broken = await page.locator('[data-testid="conj-table"] tr[data-form] td:first-of-type > span > span').evaluateAll((els) => els.filter((e) => e.getClientRects().length > 1 || e.getBoundingClientRect().height > 60).map((e) => e.textContent))
      expect(broken, id).toEqual([])
      expect(await mainActions(page), id).toEqual([en['lesson.practice']])
    }
  })

  for (const [name, settings, said] of [
    ['always', { furigana: 'always' }, ['がっこう']],
    ['on tap', { furigana: 'tap' }, ['がっこう']],
    ['always, with romaji', { furigana: 'always', romaji: true }, ['がっこう', 'gakkou']],
  ] as const)
    test(`the reading is said once (furigana ${name})`, async ({ page }) => {
      await start(page, { settings })
      await page.goto('./#/word/n5-v-0166')
      await expect(page.getByTestId('word-page')).toBeVisible()
      const text = await page.locator('main h1, main .entry-head').evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText).join(' '))
      expect(text.replace(/\s/g, '').match(/がっこう|gakkou/g)).toEqual(said)
    })
})

const PAGES = (reader: 'chinese' | 'other') => ['', 'path/N5', 'path/N1', 'level/N5/grammar/2', 'level/N1/grammar/3', 'grammar/n2-g-020', 'level/N5/vocab/6', reader === 'chinese' ? 'level/N3/kanji/1?to=4' : 'level/N5/kanji/2', 'kanji/n5-k-020', 'word/n5-v-0390', 'word/n5-v-0166', 'word/n5-v-0285', 'level/N5/conjugation/te', 'level/N4/conjugation/causativePassive', 'topic/particles?level=N5']

for (const [lang, reader, theme] of [
  ['zh-Hant', 'chinese', 'light'],
  ['en', 'other', 'dark'],
] as const) {
  test(`360 px, ${lang}, ${theme}: no sideways scroll, 44 px targets, readings of 10 px or more`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 })
    await start(page, { lang, reader, theme, progress: TWO_STEPS })
    for (const route of PAGES(reader)) {
      await page.goto(`./#/${route}`)
      await expect(page.locator('main h1').first(), route).toBeAttached()
      await page.waitForLoadState('networkidle')
      const found = await page.evaluate(() => {
        const seen = (e: Element) => e.checkVisibility() && e.getBoundingClientRect().width > 0
        return {
          wide: document.documentElement.scrollWidth - innerWidth,
          // Links inside running text are text; the rest is pressed with a thumb.
          small: [...document.querySelectorAll('main a, main button, main summary')]
            .filter((e) => seen(e) && !e.closest('p, .sr-only') && !e.closest('[data-testid="ahead-note"]'))
            .map((e) => ({ t: (e.textContent || e.getAttribute('aria-label') || '').slice(0, 24), r: e.getBoundingClientRect() }))
            .filter(({ r }) => r.height < 43.5 || r.width < 43.5)
            .map(({ t, r }) => `${t} ${Math.round(r.width)}×${Math.round(r.height)}`),
          tiny: [...document.querySelectorAll('main rt, main .sq-rt')].filter((e) => seen(e) && parseFloat(getComputedStyle(e).fontSize) < 10).map((e) => `${e.textContent} ${getComputedStyle(e).fontSize}`).slice(0, 5),
        }
      })
      expect(found, route).toEqual({ wide: 0, small: [], tiny: [] })
    }
  })

  for (const width of [390, 1280])
    test(`no accessibility faults, ${lang}, ${theme}, ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await start(page, { lang, reader, theme, progress: { ...TWO_STEPS, cards: { 'n5-v-0001': card(0) } } })
      for (const route of PAGES(reader)) {
        await page.goto(`./#/${route}`)
        await expect(page.locator('main h1').first(), route).toBeAttached()
        await page.waitForLoadState('networkidle')
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
        expect(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`), route).toEqual([])
      }
    })
}
