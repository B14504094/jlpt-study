import { expect, test, type Page } from './test.ts'
import en from '../src/i18n/en.json' with { type: 'json' }
import zh from '../src/i18n/zh-Hant.json' with { type: 'json' }

// The declutter and desktop-layout pass: one language at a time, the key point first with the rest under
// "More", finished path stages folded, focus mode in practice and tests, furigana over new kanji only,
// and on a computer a sidebar, card grids and a side panel in practice. Phones keep one column.

const day = () => Math.floor(Date.now() / 86_400_000)

async function start(page: Page, opts: { lang?: 'en' | 'zh-Hant' | null; settings?: object; progress?: object } = {}) {
  await page.addInitScript(
    ({ lang, settings, progress }) => {
      if (localStorage.getItem('jlpt.settings.v1')) return
      if (lang) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang, ...settings }, version: 1 }))
      if (progress) localStorage.setItem('jlpt.progress.v1', JSON.stringify({ state: progress, version: 2 }))
    },
    { lang: opts.lang === undefined ? 'zh-Hant' : opts.lang, settings: opts.settings ?? {}, progress: opts.progress ?? null },
  )
}

/** Visible English words on the page (names such as JLPT and the level codes aside). */
async function englishWords(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = []
    const walk = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT)
    while (walk.nextNode()) {
      const el = walk.currentNode.parentElement!
      if (el.closest('[lang="ja"], rt, [hidden], details:not([open]) > :not(summary)') || !el.checkVisibility()) continue
      for (const m of walk.currentNode.textContent!.match(/[A-Za-z]{3,}/g) ?? []) if (!/^(JLPT)$/.test(m)) out.push(m)
    }
    return out
  })
}

test.describe('phone', () => {
  // These check the phone layout (E2E_BROWSERS=all also runs the suite in 1280 px windows).
  test.skip(({ viewport }) => (viewport?.width ?? 0) >= 1024, 'phone layout')
  test('a new visitor gets one language: the welcome has no "both languages" switch, and no English shows in Chinese', async ({ page }) => {
    await start(page, { lang: null })
    await page.goto('./#/')
    await expect(page.getByRole('dialog')).toBeVisible()
    await expect(page.getByRole('dialog').getByRole('switch')).toHaveCount(0)
    await page.getByTestId('lang-zh-Hant').click()
    expect((await page.getByRole('dialog').innerText()).replaceAll('JLPT', '')).not.toMatch(/[A-Za-z]{3,}/)
    await page.getByTestId('reader-chinese').click()
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('jlpt.settings.v1')!).state)
    expect(saved.showBoth).toBe(false)
    for (const url of ['./#/', './#/path/N5', './#/topic/particles?level=N5', './#/grammar/n5-g-001', './#/level/N5/vocab/1']) {
      await page.goto(url)
      await expect(page.locator('main h1, main [data-testid]').first()).toBeVisible()
      await page.waitForLoadState('networkidle')
      expect(await englishWords(page), url).toEqual([])
    }
  })

  test('the levels are one row without descriptions; a finished path stage is folded', async ({ page }) => {
    const done = { kana: { at: 1 }, 'topic:pronunciation:N5': { at: 1 }, 'topic:sentence-basics:N5': { at: 1 }, 'guide:N5': { at: 1 } }
    await start(page, { progress: { cards: {}, done } })
    await page.goto('./#/')
    await expect(page.getByTestId('level-N5')).not.toContainText(zh['level.desc.N5'])
    await page.goto('./#/path/N5')
    const first = page.getByTestId('stage-start')
    await expect(first).toHaveAttribute('data-finished', 'true')
    await expect(page.getByTestId('step-kana')).toHaveCount(0)
    await page.getByTestId('stage-toggle-start').click()
    await expect(page.getByTestId('step-kana')).toBeVisible()
    // The next stage is open; its description waits behind "About".
    await expect(page.locator('[data-testid^="step-vocab:"]').first()).toBeVisible()
  })

  test('topic and grammar pages show the key point first and fold the rest under "More"', async ({ page }) => {
    await start(page)
    await page.goto('./#/topic/numbers?level=N5')
    const more = page.getByTestId('more').first()
    await expect(more).toBeVisible()
    await expect(more).not.toHaveAttribute('open')
    await more.locator('summary').click()
    await expect(more).toHaveAttribute('open')
    // A long table shows its first rows and "Show all".
    const all = page.getByTestId('table-all').first()
    await all.scrollIntoViewIfNeeded()
    const rows = all.locator('xpath=preceding-sibling::*[1]//tbody/tr')
    const total = await rows.count()
    expect(await rows.locator('visible=true').count()).toBe(4)
    await all.click()
    expect(await rows.locator('visible=true').count()).toBe(total)

    await page.goto('./#/grammar/n5-g-001')
    await expect(page.getByText(zh['grammar.explanation'], { exact: true })).toBeVisible()
    await expect(page.getByText(zh['grammar.notes'], { exact: true })).toBeHidden()
    await page.getByTestId('more').locator('summary').click()
    await expect(page.getByText(zh['grammar.notes'], { exact: true })).toBeVisible()
  })

  test('practice runs in focus mode: no navigation, one question, and the navigation is back afterwards', async ({ page }) => {
    await start(page)
    await page.goto('./#/practice/N5/vocab/1')
    await expect(page.getByTestId('question')).toBeVisible()
    await expect(page.getByRole('navigation', { name: zh['nav.main'] })).toHaveCount(0)
    await expect(page.getByTestId('question')).toHaveCount(1)
    await page.getByRole('link', { name: zh['practice.quit'] }).click()
    await expect(page.getByRole('navigation', { name: zh['nav.main'] }).first()).toBeVisible()
  })

  test('"New kanji" furigana leaves out readings over kanji learned in a kanji lesson', async ({ page }) => {
    const card = { ef: 2.5, iv: 3, reps: 2, due: day() + 3, lapses: 0 }
    await start(page, { settings: { furigana: 'unlearned' } })
    await page.goto('./#/word/n5-v-0323')
    await expect(page.locator('main h1')).toBeVisible()
    const before = await page.locator('main rt').count()
    expect(before).toBeGreaterThan(0)
    // 人 learned in kanji lesson 1: its readings go.
    await page.evaluate((card) => {
      const p = JSON.parse(localStorage.getItem('jlpt.progress.v1') ?? '{"state":{},"version":2}')
      p.state.cards = { ...(p.state.cards ?? {}), 'n5-k-004': card }
      localStorage.setItem('jlpt.progress.v1', JSON.stringify(p))
    }, card)
    await page.reload()
    await expect(page.locator('main h1')).toBeVisible()
    await expect.poll(() => page.locator('main rt').count()).toBeLessThan(before)
    // Settings offers the mode.
    await page.goto('./#/settings')
    await expect(page.getByRole('radio', { name: zh['settings.furigana.unlearned'] })).toHaveAttribute('aria-checked', 'true')
  })

  test('a phone has no sidebar or side panel', async ({ page }) => {
    await start(page)
    await page.goto('./#/topic/particles?level=N5')
    await expect(page.getByTestId('side-contents')).toHaveCount(0)
    await page.goto('./#/practice/N5/vocab/1')
    await expect(page.getByTestId('question')).toBeVisible()
    // The keys are for a keyboard: a phone does not list them.
    await expect(page.getByTestId('session-keys')).toBeHidden()
  })
})

test.describe('computer', () => {
  test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false })

  test('the topic contents in the sidebar; Home has its levels in one row', { tag: '@live' }, async ({ page }) => {
    await start(page, { lang: 'en' })
    await page.goto('./#/')
    await expect(page.getByTestId('next-step')).toBeVisible()
    const n5 = await page.getByTestId('level-N5').boundingBox()
    const n4 = await page.getByTestId('level-N4').boundingBox()
    expect(n4!.y).toBe(n5!.y) // side by side
    await page.goto('./#/topic/particles?level=N5')
    await expect(page.getByTestId('side-contents')).toBeVisible()
    // Prose keeps a reading width; the page is wider than that.
    const prose = await page.locator('section .measure').first().boundingBox()
    expect(prose!.width).toBeLessThan(700)
  })

  test('practice: one question alone on the page, its answers side by side, the keys under it', async ({ page }) => {
    await start(page, { lang: 'en' })
    await page.goto('./#/practice/N5/grammar/1')
    await expect(page.getByTestId('question')).toBeVisible()
    await expect(page.getByTestId('session-keys')).toContainText(en['practice.keysChoose'])
    await expect(page.getByRole('navigation', { name: en['nav.main'] })).toHaveCount(0)
    const q = page.getByTestId('question')
    if ((await q.getAttribute('data-kind')) === 'mc' && (await page.getByTestId('option-3').count())) {
      const a = await page.getByTestId('option-0').boundingBox()
      const b = await page.getByTestId('option-1').boundingBox()
      // Under each other: parts of sentences, which are long, and the answers beside a dialogue or a text. (The first
      // question is a different one each time.)
      if (await q.locator(".answers[data-size='clause'], .q-side > .answers").count()) expect(b!.y).toBeGreaterThan(a!.y)
      else expect(b!.y).toBe(a!.y)
    }
  })

  test('a checkpoint test keeps its question list one press away', async ({ page }) => {
    await start(page, { lang: 'en' })
    await page.goto('./#/checkpoint/N5')
    await page.getByTestId('checkpoint-start').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByTestId('test-list').click()
    await expect(page.getByRole('dialog').getByRole('group', { name: en['checkpoint.sections'] })).toBeVisible()
  })
})
