/** Keyboard, link and text-to-speech audits (run from screenshots.ts). */
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Browser, Page } from '@playwright/test'
import { BASE, HEIGHTS, Tracker, capture, newContext, pool, settle, tr, type Lang, type Setup, type Variant } from './common.ts'

const variant = (lang: Lang, theme: 'light' | 'dark', width: 375 | 768 | 1280): Variant => ({ lang, theme, width, height: HEIGHTS[width], name: `${lang}-${theme}-${width}` })
const Q = '[data-testid="question"]'

async function open(browser: Browser, v: Variant, setup: Setup, route: string, seed?: number) {
  const context = await newContext(browser, v, setup)
  const page = await context.newPage()
  page.setDefaultTimeout(20_000)
  const tracker = new Tracker(page)
  if (seed === undefined) {
    await page.goto(BASE + route)
  } else {
    await page.goto(`${BASE}#/about`)
    await settle(page, tracker)
    await page.evaluate((x) => (window as unknown as { __resetRandom: (n: number) => void }).__resetRandom(x), seed)
    await page.evaluate((r) => (location.hash = r.slice(1)), route)
  }
  await settle(page, tracker)
  return { context, page, tracker }
}

// ---------- keyboard ----------

interface TabWalk {
  candidates: number
  reached: number
  presses: number
  wrapped: boolean
  trapped: boolean
  stuckOn?: string
  unreachable: string[]
  noIndicator: string[]
  indicators: Record<string, number>
  outsideDialog?: number
  order: string[]
}

/** Tab through the page from the top and record what receives focus and whether the focus is visible. */
async function tabWalk(page: Page): Promise<TabWalk> {
  const candidates = await page.evaluate(() => {
    const sel = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'
    const els = [...document.querySelectorAll<HTMLElement>(sel)].filter((el) => {
      const r = el.getBoundingClientRect()
      return el.checkVisibility({ visibilityProperty: true }) && r.width > 0 && r.height > 0
    })
    const base: Record<string, string>[] = []
    // An autofocused input must not be measured in its focused state.
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    els.forEach((el, i) => {
      el.setAttribute('data-kb', String(i))
      const s = getComputedStyle(el)
      base.push({ outlineStyle: s.outlineStyle, outlineWidth: s.outlineWidth, boxShadow: s.boxShadow, borderColor: s.borderTopColor, background: s.backgroundColor })
    })
    ;(window as unknown as { __kb: unknown }).__kb = base
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    return els.length
  })
  await page.mouse.click(2, 2)
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.())
  const seen = new Map<number, { desc: string; indicator: string }>()
  const order: string[] = []
  let wrapped = false
  let stuckOn: string | undefined
  let last = -2
  let presses = 0
  let outsideDialog = 0
  let bodyHits = 0
  const hasDialog = (await page.locator('[role="dialog"]').count()) > 0
  for (; presses < candidates + 12; presses++) {
    await page.keyboard.press('Tab')
    await page.waitForTimeout(40)
    const probe = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      if (!el || el === document.body || el === document.documentElement) return { idx: -1, desc: 'body', indicator: 'n/a', inDialog: false }
      const idx = Number(el.getAttribute('data-kb') ?? -3)
      const base = (window as unknown as { __kb: Record<string, string>[] }).__kb[idx]
      const s = getComputedStyle(el)
      let indicator = 'none'
      if (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) indicator = `outline ${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`
      else if (base && s.boxShadow !== base.boxShadow && s.boxShadow !== 'none') indicator = 'box-shadow'
      else if (base && s.borderTopColor !== base.borderColor) indicator = `border-color ${base.borderColor} → ${s.borderTopColor}`
      else if (base && s.backgroundColor !== base.background) indicator = 'background'
      const label = (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)
      const tid = el.getAttribute('data-testid')
      return {
        idx,
        desc: `${el.tagName.toLowerCase()}${el.getAttribute('role') ? `[role=${el.getAttribute('role')}]` : ''}${tid ? `[${tid}]` : ''} "${label}" .${(el.getAttribute('class') ?? '').slice(0, 50)}`,
        indicator,
        inDialog: !!el.closest('[role="dialog"]'),
      }
    })
    if (probe.idx === -1) {
      // Focus left the page (browser chrome). With a dialog open, go round once more: the dialog is last in
      // the DOM, so the controls behind it only come after the wrap.
      bodyHits++
      if (seen.size > 0 && (!hasDialog || bodyHits > 1)) {
        wrapped = true
        break
      }
      continue
    }
    if (probe.idx === last) {
      stuckOn = probe.desc
      break
    }
    if (seen.has(probe.idx)) {
      wrapped = true
      break
    }
    last = probe.idx
    seen.set(probe.idx, { desc: probe.desc, indicator: probe.indicator })
    if (order.length < 80) order.push(probe.desc)
    if (hasDialog && !probe.inDialog) outsideDialog++
  }
  const unreachable = await page.evaluate(
    (reached) =>
      [...document.querySelectorAll<HTMLElement>('[data-kb]')]
        .filter((el) => !reached.includes(Number(el.getAttribute('data-kb'))))
        .map((el) => `${el.tagName.toLowerCase()}${el.getAttribute('data-testid') ? `[${el.getAttribute('data-testid')}]` : ''} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)}" tabindex=${el.getAttribute('tabindex')}`),
    [...seen.keys()],
  )
  const indicators: Record<string, number> = {}
  for (const x of seen.values()) {
    const kind = x.indicator.split(' ')[0]
    indicators[kind] = (indicators[kind] ?? 0) + 1
  }
  return {
    candidates,
    reached: seen.size,
    presses,
    wrapped,
    trapped: !wrapped && seen.size < candidates,
    stuckOn,
    unreachable: unreachable.slice(0, 30),
    noIndicator: [...seen.values()].filter((x) => x.indicator === 'none').map((x) => x.desc).slice(0, 30),
    indicators,
    outsideDialog: hasDialog ? outsideDialog : undefined,
    order,
  }
}

export async function keyboardAudit(browser: Browser): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {}
  for (const theme of ['light', 'dark'] as const) {
    const v = variant('en', theme, 1280)
    const res: Record<string, unknown> = {}
    const t = (k: string, vars?: Record<string, string | number>) => tr('en', k, vars)

    // Plain pages: tab order and focus visibility.
    for (const [name, route, setup] of [
      ['home', '#/', { progress: 'seeded' }],
      ['settings', '#/settings', {}],
      ['level-N5', '#/level/N5', {}],
      ['search', '#/search?q=eat', {}],
    ] as [string, string, Setup][]) {
      const { context, page } = await open(browser, v, setup, route)
      res[name] = await tabWalk(page)
      if (name === 'settings') {
        // Radio groups: do the arrow keys move the selection?
        const first = page.getByRole('radiogroup').first().getByRole('radio').first()
        await first.focus()
        const before = await page.evaluate(() => document.activeElement?.textContent)
        await page.keyboard.press('ArrowRight')
        const after = await page.evaluate(() => document.activeElement?.textContent)
        ;(res[name] as Record<string, unknown>).radioArrowKeys = before !== after
        // Switch: Space and Enter toggle it?
        const sw = page.getByRole('switch').first()
        const s0 = await sw.getAttribute('aria-checked')
        await sw.focus()
        await page.keyboard.press('Space')
        const s1 = await sw.getAttribute('aria-checked')
        await page.keyboard.press('Enter')
        const s2 = await sw.getAttribute('aria-checked')
        ;(res[name] as Record<string, unknown>).switchKeys = { space: s0 !== s1, enter: s1 !== s2 }
      }
      await context.close()
    }

    // Language picker (modal dialog on the first visit).
    {
      const { context, page } = await open(browser, v, { lang: null }, '#/')
      const focusAtOpen = await page.evaluate(() => {
        const el = document.activeElement
        return { tag: el?.tagName, inDialog: !!el?.closest('[role="dialog"]') }
      })
      const walk = await tabWalk(page)
      await page.keyboard.press('Escape')
      const stillOpen = (await page.locator('[role="dialog"]').count()) > 0
      // Radios in the dialog: arrow keys?
      const radio = page.getByRole('dialog').getByRole('radio').first()
      await radio.focus()
      await page.keyboard.press('ArrowDown')
      const arrowMoves = await page.evaluate(() => document.activeElement?.getAttribute('aria-checked') !== null && document.activeElement !== document.querySelector('[role="dialog"] [role="radio"]'))
      await page.keyboard.press('Space')
      res['language-picker'] = { focusAtOpen, walk, escapeCloses: !stillOpen, arrowMoves }
      await context.close()
    }

    // Kana detail dialog.
    {
      const { context, page } = await open(browser, v, {}, '#/kana')
      const trigger = page.getByTestId('kana-あ')
      await trigger.focus()
      await page.keyboard.press('Enter')
      await page.getByTestId('kana-detail').waitFor()
      const focusAtOpen = await page.evaluate(() => ({ tag: document.activeElement?.tagName, inDialog: !!document.activeElement?.closest('[role="dialog"]') }))
      const walk = await tabWalk(page)
      await page.keyboard.press('Escape')
      await page.waitForTimeout(100)
      const closed = (await page.getByTestId('kana-detail').count()) === 0
      const focusAfterClose = await page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? document.activeElement?.tagName)
      res['kana-detail-dialog'] = { focusAtOpen, outsideDialogReached: walk.outsideDialog, candidates: walk.candidates, reached: walk.reached, escapeCloses: closed, focusAfterClose }
      await context.close()
    }

    // Practice: multiple-choice keys 1–4 and Enter.
    {
      const { context, page } = await open(browser, v, {}, '#/practice/N5/grammar/1', 52)
      await page.locator(Q).waitFor()
      const walk = await tabWalk(page)
      const keys: Record<string, unknown>[] = []
      for (const key of ['1', '2', '3', '4']) {
        await page.locator(Q).waitFor()
        const kind = await page.locator(Q).getAttribute('data-kind')
        const before = await page.locator(Q).textContent()
        await page.mouse.click(2, 2)
        await page.keyboard.press(key)
        const n = Number(key.replace('Numpad', ''))
        const feedback = await page
          .getByTestId('feedback')
          .waitFor({ timeout: 1500 })
          .then(() => true)
          .catch(() => false)
        const pressed = await page.getByTestId(`option-${n - 1}`).getAttribute('aria-pressed')
        const focusOnNext = await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))
        await page.waitForTimeout(260)
        await page.keyboard.press('Enter')
        const advanced = await page
          .waitForFunction((prev) => document.querySelector('[data-testid="question"]')?.textContent !== prev || !!document.querySelector('[data-testid="session-summary"]'), before, { timeout: 1500 })
          .then(() => true)
          .catch(() => false)
        keys.push({ key, kind, selectsOption: pressed === 'true', feedbackShown: feedback, focusMovesTo: focusOnNext, enterGoesNext: advanced })
      }
      // Enter on a focused option (not yet answered): is it chosen once?
      await page.locator(Q).waitFor()
      const opt = page.getByTestId('option-1')
      await opt.focus()
      await page.keyboard.press('Enter')
      const enterOnOption = await page
        .getByTestId('feedback')
        .waitFor({ timeout: 1500 })
        .then(() => true)
        .catch(() => false)
      res['practice-mc'] = { walk, keys, enterOnFocusedOptionAnswers: enterOnOption }
      await context.close()
    }

    // Flashcard keys (Space / Enter flip, 1–4 grade): answer through a practice session until a flashcard shows up.
    {
      const { context, page } = await open(browser, v, {}, '#/practice/N5/vocab/7', 21)
      let kind: string | null = null
      let flip = false
      let grade = false
      let enterOnQuitFlips: boolean | null = null
      for (let n = 0; n < 16; n++) {
        const state = await Promise.race([
          page.locator(Q).waitFor({ timeout: 6000 }).then(() => 'q'),
          page.getByTestId('session-summary').waitFor({ timeout: 6000 }).then(() => 'summary'),
        ]).catch(() => 'none')
        if (state !== 'q') break
        kind = await page.locator(Q).getAttribute('data-kind')
        if (kind === 'flash') break
        if (kind === 'mc' || kind === 'order') {
          await page.keyboard.press('1')
        } else if (kind === 'type') {
          await page.getByTestId('reading-input').fill('あ')
          await page.keyboard.press('Enter')
        } else break
        await page.getByTestId('feedback').waitFor({ timeout: 3000 }).catch(() => {})
        await page.getByTestId('next').click()
        await page.waitForTimeout(120)
      }
      if (kind === 'flash') {
        const before = await page.locator(Q).textContent()
        // Enter on a focused link (Quit) should follow the link, not flip the card.
        const quit = page.locator('main a').filter({ hasText: /Quit|結束/ }).first()
        if (await quit.count()) {
          await quit.focus()
          const hash = await page.evaluate(() => location.hash)
          await page.keyboard.press('Enter')
          await page.waitForTimeout(300)
          const flippedNow = (await page.getByTestId('grade-4').count()) > 0
          const left = (await page.evaluate(() => location.hash)) !== hash
          enterOnQuitFlips = flippedNow && !left
        }
        if (!(await page.getByTestId('grade-4').count())) {
          await page.mouse.click(2, 2)
          await page.keyboard.press('Space')
        }
        flip = await page
          .getByTestId('grade-4')
          .waitFor({ timeout: 1500 })
          .then(() => true)
          .catch(() => false)
        await page.keyboard.press('3')
        grade = await page
          .waitForFunction((prev) => document.querySelector('[data-testid="question"]')?.textContent !== prev || !!document.querySelector('[data-testid="session-summary"]'), before, { timeout: 1500 })
          .then(() => true)
          .catch(() => false)
      }
      res['flashcard'] = { reachedKind: kind, spaceOrEnterFlips: flip, numberGrades: grade, enterOnFocusedQuitFlipsInsteadOfLeaving: enterOnQuitFlips }
      await context.close()
    }

    // Typed question.
    {
      const { context, page } = await open(browser, v, { drill: { kinds: ['type'], size: 10 } }, '#/conjugation/drill/run', 41)
      await page.locator(Q).waitFor()
      const focused = await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))
      const walk = await tabWalk(page)
      await page.getByTestId('reading-input').focus()
      await page.keyboard.type('tabete12')
      const value = await page.getByTestId('reading-input').inputValue()
      const before = await page.locator(Q).textContent()
      await page.keyboard.press('Enter')
      const feedback = await page
        .getByTestId('feedback')
        .waitFor({ timeout: 1500 })
        .then(() => true)
        .catch(() => false)
      await page.waitForTimeout(260)
      await page.keyboard.press('Enter')
      const advanced = await page
        .waitForFunction((prev) => document.querySelector('[data-testid="question"]')?.textContent !== prev, before, { timeout: 1500 })
        .then(() => true)
        .catch(() => false)
      await page.waitForTimeout(100)
      const refocused = await page.evaluate(() => document.activeElement?.getAttribute('data-testid'))
      res['typed'] = { inputFocusedOnLoad: focused === 'reading-input', typedValue: value, digitsStayInInput: /12$/.test(value) || /１２$/.test(value), enterSubmits: feedback, enterGoesNext: advanced, inputFocusedOnNext: refocused === 'reading-input', walk }
      await context.close()
    }

    // Mock exam (test mode).
    {
      const { context, page, tracker } = await open(browser, v, {}, '#/mock/N5', 91)
      await page.evaluate(() => (window as unknown as { __resetRandom: (n: number) => void }).__resetRandom(91))
      const startWalk = await tabWalk(page)
      await page.getByTestId('mock-start').focus()
      await page.keyboard.press('Enter')
      await page.getByTestId('test').waitFor()
      const position = async () => Number(await page.locator('[data-testid="test"] button[aria-current="true"]').textContent())
      const walk = await tabWalk(page)
      await page.mouse.click(2, 2)
      await page.keyboard.press('3')
      const selects = (await page.getByTestId('option-2').getAttribute('aria-pressed')) === 'true'
      await page.keyboard.press('2')
      const changes = (await page.getByTestId('option-1').getAttribute('aria-pressed')) === 'true'
      const p0 = await position()
      await page.keyboard.press('Enter')
      const p1 = await position()
      // Enter on the focused "Previous" button: expected to go back one question.
      await page.getByRole('button', { name: t('checkpoint.prev') }).focus()
      await page.keyboard.press('Enter')
      const p2 = await position()
      // Space on the focused "Previous" button.
      await page.getByRole('button', { name: t('checkpoint.prev') }).focus()
      await page.keyboard.press('Space')
      const p3 = await position()
      // Enter on a focused option button.
      const optBefore = await position()
      await page.getByTestId('option-0').focus()
      await page.keyboard.press('Enter')
      const optAfter = await position()
      // Enter on the focused "Quit" button: expected to ask for confirmation.
      const dialogs0 = tracker.dialogs.length
      await page.getByRole('button', { name: t('practice.quit') }).focus()
      await page.keyboard.press('Enter')
      await page.waitForTimeout(150)
      const quitDialog = tracker.dialogs.length > dialogs0
      res['mock'] = {
        startWalk,
        walk,
        numberKeySelects: selects,
        numberKeyChangesChoice: changes,
        enterGoesNext: { from: p0, to: p1 },
        enterOnFocusedPrevious: { from: p1, to: p2, expected: p1 - 1 },
        spaceOnFocusedPrevious: { from: p2, to: p3, expected: p2 - 1 },
        enterOnFocusedOption: { from: optBefore, to: optAfter, expected: optBefore },
        enterOnFocusedQuitOpensConfirm: quitDialog,
      }
      await context.close()
    }
    out[v.name] = res
  }
  return out
}

// ---------- text-to-speech fallback ----------

export async function ttsAudit(browser: Browser, dir: string): Promise<Record<string, unknown>> {
  mkdirSync(dir, { recursive: true })
  const out: Record<string, unknown> = {}
  // What the test browser really has (no override).
  {
    const context = await browser.newContext()
    const page = await context.newPage()
    await page.goto(BASE)
    await page.waitForTimeout(2500)
    out.realBrowserVoices = await page.evaluate(() => speechSynthesis.getVoices().map((x) => `${x.name} (${x.lang})`))
    await context.close()
  }
  for (const lang of ['zh-Hant', 'en'] as const) {
    const v = variant(lang, 'light', 375)
    const t = (k: string) => tr(lang, k)
    const res: Record<string, unknown> = {}
    const shot = (page: Page, name: string) => capture(page, v, join(dir, `${lang}-${name}.png`), 'page')

    // A listening item.
    for (const [name, id] of [
      ['listening-task', 'n5-ls-001'],
      ['listening-quick', 'n5-ls-022'],
    ]) {
      const { context, page } = await open(browser, v, { voice: 'none' }, `#/listening/${id}`)
      const info: Record<string, unknown> = {
        playDisabled: await page.getByTestId('play').isDisabled(),
        messageVisible: await page.getByText(t('listen.noVoice'), { exact: false }).first().isVisible().catch(() => false),
        transcriptToggle: (await page.getByTestId('transcript-toggle').count()) > 0,
        optionsHidden: ((await page.locator('main').textContent()) ?? '').includes('・・・'),
      }
      if (info.transcriptToggle) {
        await page.getByTestId('transcript-toggle').click()
        info.transcriptLines = await page.locator('[data-testid="transcript"] li').count()
        info.transcriptHasChoices = await page.locator('[data-testid="transcript"] li').evaluateAll((els) => els.some((el) => /^\s*\S*\s*[1-4]、/.test(el.textContent ?? '') || /[1-4]、/.test(el.textContent ?? '')))
      }
      await shot(page, `${name}-no-voice`)
      await page.getByTestId('option-0').click()
      info.canAnswer = await page
        .getByTestId('feedback')
        .waitFor({ timeout: 1500 })
        .then(() => true)
        .catch(() => false)
      res[name] = info
      await context.close()
    }

    // Vocabulary practice: are listening questions asked when nothing can be played?
    {
      const { context, page } = await open(browser, v, { voice: 'none' }, '#/practice/N5/vocab/7', 51)
      const kinds: string[] = []
      let listenQuestions = 0
      let speakerButtons = 0
      for (let i = 0; i < 20; i++) {
        await page.locator(`${Q}, [data-testid="session-summary"]`).first().waitFor()
        if (await page.getByTestId('session-summary').isVisible()) break
        const kind = (await page.locator(Q).getAttribute('data-kind')) ?? ''
        const ins = ((await page.locator(`${Q} p`).first().textContent()) ?? '').trim()
        kinds.push(`${kind}:${ins}`)
        if (ins === t('q.listen')) listenQuestions++
        speakerButtons += await page.locator(`button[aria-label="${t('common.listen')}"]`).count()
        if (i === 0) await shot(page, 'vocab-practice-no-voice')
        if (kind === 'mc' || kind === 'order') {
          await page.getByTestId('option-0').click()
          await page.getByTestId('next').click()
        } else if (kind === 'type') {
          await page.getByTestId('reading-input').fill('a')
          await page.getByTestId('reading-input').press('Enter')
          await page.getByTestId('next').click()
        } else if (kind === 'flash') {
          await page.getByTestId('flash-flip').click()
          await page.getByTestId('grade-4').click()
        } else if (kind === 'match') {
          const ids = await page.locator('[data-testid^="match-left-"]').evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')!.replace('match-left-', '')))
          for (const id of ids) {
            await page.getByTestId(`match-left-${id}`).click()
            await page.getByTestId(`match-right-${id}`).click()
          }
          await page.getByTestId('next').click()
        }
      }
      res['vocab-practice'] = { kinds, listenQuestions, speakerButtons, note: 'without a voice the session is built with listen: false, so listening questions are replaced by other kinds' }
      await context.close()
    }

    // The same session with a voice, for comparison: the listening question itself.
    {
      const { context, page } = await open(browser, v, { voice: 'ja' }, '#/practice/N5/vocab/7', 51)
      let found = false
      for (let i = 0; i < 20 && !found; i++) {
        await page.locator(`${Q}, [data-testid="session-summary"]`).first().waitFor()
        if (await page.getByTestId('session-summary').isVisible()) break
        const kind = (await page.locator(Q).getAttribute('data-kind')) ?? ''
        const ins = ((await page.locator(`${Q} p`).first().textContent()) ?? '').trim()
        if (ins === t('q.listen')) {
          found = true
          await shot(page, 'vocab-listen-question-with-voice')
          break
        }
        if (kind === 'mc' || kind === 'order') {
          await page.getByTestId('option-0').click()
          await page.getByTestId('next').click()
        } else if (kind === 'type') {
          await page.getByTestId('reading-input').fill('a')
          await page.getByTestId('reading-input').press('Enter')
          await page.getByTestId('next').click()
        } else if (kind === 'flash') {
          await page.getByTestId('flash-flip').click()
          await page.getByTestId('grade-4').click()
        } else break
      }
      res['vocab-listen-with-voice'] = { found, transcriptOrTextFallbackInQuestion: found ? (await page.locator(`${Q} [data-testid="transcript-toggle"]`).count()) > 0 : null }
      await context.close()
    }

    // Vocabulary lesson and settings: what tells the learner there is no audio?
    {
      const { context, page } = await open(browser, v, { voice: 'none' }, '#/level/N5/vocab/7')
      res['vocab-lesson'] = { speakerButtons: await page.locator(`button[aria-label="${t('common.listen')}"]`).count(), anyNoVoiceMessage: (await page.getByText(t('listen.noVoice'), { exact: false }).count()) > 0 }
      await context.close()
    }
    {
      const { context, page } = await open(browser, v, { voice: 'none' }, '#/settings')
      res['settings'] = { speechNoneShown: await page.getByText(t('settings.speech.none'), { exact: false }).first().isVisible().catch(() => false) }
      await shot(page, 'settings-no-voice')
      await context.close()
    }

    // Kana drill, listen mode.
    {
      const { context, page } = await open(browser, v, { voice: 'none' }, '#/kana/drill')
      await page.getByRole('radiogroup', { name: t('kana.drill.mode') }).getByRole('radio').nth(2).click()
      res['kana-drill-listen'] = {
        startDisabled: await page.getByTestId('kana-drill-start').isDisabled(),
        messageVisible: await page.getByText(t('listen.noVoice'), { exact: false }).first().isVisible().catch(() => false),
      }
      await shot(page, 'kana-drill-listen-no-voice')
      await context.close()
    }

    // Mock exam listening section.
    {
      const { context, page } = await open(browser, v, { voice: 'none' }, '#/mock/N5', 91)
      await page.evaluate(() => (window as unknown as { __resetRandom: (n: number) => void }).__resetRandom(91))
      const startMentionsVoice = ((await page.locator('main').innerText()) ?? '').includes(t('listen.noVoice'))
      await page.getByTestId('mock-start').click()
      for (let sec = 0; sec < 2; sec++) {
        await page.getByTestId('test').waitFor()
        const numbers = page.locator('[data-testid="test"] button[aria-current]')
        await numbers.nth((await numbers.count()) - 1).click()
        await page.getByTestId('finish').click()
        await page.getByTestId('mock-continue').click()
      }
      await page.getByTestId('test').waitFor()
      await page.getByTestId('player').waitFor()
      const numbers = page.locator('[data-testid="test"] button[aria-current]')
      const total = await numbers.count()
      let hidden = 0
      for (let i = 0; i < total; i++) {
        await numbers.nth(i).click()
        if (((await page.locator(Q).textContent()) ?? '').includes('・・・')) hidden++
      }
      await numbers.nth(0).click()
      res['mock-listening'] = {
        startPageWarnsAboutVoice: startMentionsVoice,
        listeningQuestions: total,
        playDisabled: await page.getByTestId('play').isDisabled(),
        messageVisible: await page.getByText(t('listen.noVoice'), { exact: false }).first().isVisible().catch(() => false),
        transcriptToggle: (await page.getByTestId('transcript-toggle').count()) > 0,
        questionsWithChoicesHidden: hidden,
      }
      await shot(page, 'mock-listening-no-voice')
      if (hidden > 0) {
        for (let i = 0; i < total; i++) {
          await numbers.nth(i).click()
          if (((await page.locator(Q).textContent()) ?? '').includes('・・・')) break
        }
        await shot(page, 'mock-listening-spoken-choices-no-voice')
      }
      await context.close()
    }
    out[lang] = res
  }
  return out
}

// ---------- links ----------

interface LinkAudit {
  internal: { checked: number; found: number; capped: boolean; dead: { route: string; reason: string; from?: string }[]; consoleErrors: { route: string; messages: string[] }[] }
  anchors: { total: number; missingTarget: { href: string; on: string }[]; directNavigation: { href: string; rendersNotFound: boolean } | null }
  external: { url: string; status: number | string; ok: boolean; finalUrl?: string; on: string[] }[]
  other: string[]
}

export async function linkAudit(browser: Browser, indexFile: string, opts: { depth: number; cap: number; external: boolean }): Promise<LinkAudit> {
  const result: LinkAudit = {
    internal: { checked: 0, found: 0, capped: false, dead: [], consoleErrors: [] },
    anchors: { total: 0, missingTarget: [], directNavigation: null },
    external: [],
    other: [],
  }
  const from = new Map<string, string>()
  const anchors = new Map<string, string>()
  const external = new Map<string, Set<string>>()
  const routes: string[] = []
  const depthOf = new Map<string, number>()
  const add = (href: string, on: string, depth: number) => {
    if (href.startsWith('#/')) {
      if (!depthOf.has(href)) {
        depthOf.set(href, depth)
        from.set(href, on)
        routes.push(href)
      }
    } else if (href.startsWith('#')) {
      if (!anchors.has(`${on} ${href}`)) anchors.set(`${on} ${href}`, on)
    } else if (/^https?:/.test(href)) {
      if (!external.has(href)) external.set(href, new Set())
      external.get(href)!.add(on)
    } else if (!result.other.includes(href)) result.other.push(href)
  }
  if (existsSync(indexFile)) {
    const index = JSON.parse(readFileSync(indexFile, 'utf8')) as { variants: Record<string, { shots: Record<string, { links: string[]; url: string }> }> }
    for (const variantResult of Object.values(index.variants))
      for (const shot of Object.values(variantResult.shots)) for (const href of shot.links ?? []) add(href, shot.url.slice(shot.url.indexOf('#')), 1)
  }
  for (const seed of ['#/', '#/learn', '#/about', '#/settings', '#/search', '#/review', '#/mistakes']) add(seed, '(seed)', 1)

  const v = variant('en', 'light', 1280)
  const notFound = ['common.notFound', 'grammar.notFound', 'conj.word.notFound', 'common.error'].map((k) => tr('en', k))
  let cursor = 0
  let active = 0
  const worker = async () => {
    const context = await newContext(browser, v, {})
    const page = await context.newPage()
    const tracker = new Tracker(page)
    await page.goto(BASE)
    await settle(page, tracker)
    tracker.take()
    for (;;) {
      if (cursor >= opts.cap) {
        result.internal.capped = routes.length > opts.cap
        break
      }
      if (cursor >= routes.length) {
        // Another worker may still be adding routes.
        if (active === 0) break
        await page.waitForTimeout(150)
        continue
      }
      const i = cursor++
      active++
      const route = routes[i]
      try {
        await page.evaluate((r) => (location.hash = r.slice(1)), route)
        await page.waitForFunction(() => !document.querySelector('.animate-spin') && !!document.querySelector('main')?.textContent?.trim(), null, { timeout: 15_000 })
        await tracker.idle(page, 60, 10_000)
        const info = await page.evaluate(() => ({ text: (document.querySelector('main') as HTMLElement).innerText.slice(0, 400), links: [...new Set([...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href') ?? ''))] }))
        const log = tracker.take()
        const hit = notFound.find((x) => info.text.includes(x))
        if (hit) result.internal.dead.push({ route, reason: `shows "${hit}"`, from: from.get(route) })
        const errors = [...log.console.filter((m) => m.startsWith('error') || m.startsWith('pageerror')), ...log.failed]
        if (errors.length) result.internal.consoleErrors.push({ route, messages: errors.slice(0, 5) })
        const depth = depthOf.get(route) ?? 1
        if (depth < opts.depth) for (const href of info.links) add(href, route, depth + 1)
        else for (const href of info.links) if (!href.startsWith('#/')) add(href, route, depth + 1)
      } catch (e) {
        result.internal.dead.push({ route, reason: `did not render: ${String(e).split('\n')[0].slice(0, 120)}`, from: from.get(route) })
        tracker.take()
      }
      result.internal.checked++
      active--
    }
    await context.close()
  }
  await Promise.all([worker(), worker(), worker()])
  result.internal.found = routes.length

  // In-page anchors (`#section-id`): the target must exist on the page that links to it.
  result.anchors.total = anchors.size
  {
    const context = await newContext(browser, v, {})
    const page = await context.newPage()
    const tracker = new Tracker(page)
    await page.goto(BASE)
    await settle(page, tracker)
    const byPage = new Map<string, string[]>()
    for (const key of anchors.keys()) {
      const [on, href] = key.split(' ')
      if (!byPage.has(on)) byPage.set(on, [])
      byPage.get(on)!.push(href)
    }
    let sample: string | undefined
    for (const [on, hrefs] of byPage) {
      if (!on.startsWith('#/')) continue
      await page.evaluate((r) => (location.hash = r.slice(1)), on)
      await page.waitForFunction(() => !document.querySelector('.animate-spin') && !!document.querySelector('main')?.textContent?.trim(), null, { timeout: 15_000 }).catch(() => {})
      await tracker.idle(page, 80, 10_000)
      const missing = await page.evaluate((list) => list.filter((h) => !document.getElementById(decodeURIComponent(h.slice(1)))), hrefs)
      for (const href of missing) result.anchors.missingTarget.push({ href, on })
      sample ??= hrefs[0]
    }
    if (sample) {
      await page.goto(BASE + sample)
      await page.reload()
      await settle(page, tracker)
      const text = await page.locator('main').innerText()
      result.anchors.directNavigation = { href: sample, rendersNotFound: notFound.some((x) => text.includes(x)) }
    }
    await context.close()
  }

  // External links: HTTP status with a generic User-Agent.
  if (opts.external) {
    const list = [...external.entries()]
    await pool(list, 4, async ([url, on]) => {
      const headers = { 'User-Agent': 'Mozilla/5.0 (compatible; link-check/1.0)', Accept: 'text/html,*/*' }
      let status: number | string = 'error'
      let finalUrl: string | undefined
      for (const method of ['HEAD', 'GET']) {
        try {
          const r = await fetch(url, { method, headers, redirect: 'follow', signal: AbortSignal.timeout(20_000) })
          status = r.status
          finalUrl = r.url !== url ? r.url : undefined
          if (r.status < 400) break
        } catch (e) {
          status = `error: ${String((e as Error).cause ?? e).slice(0, 80)}`
        }
      }
      result.external.push({ url, status, ok: typeof status === 'number' && status < 400, finalUrl, on: [...on].slice(0, 4) })
    })
    result.external.sort((a, b) => a.url.localeCompare(b.url))
  }
  return result
}
