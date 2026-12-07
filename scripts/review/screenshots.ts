/**
 * UI audit: screenshots of every route and state in 12 variants (width 375 / 768 / 1280 × light / dark × zh-Hant / en),
 * with automated measurements per shot, axe-core (zh-Hant, 375 px, both themes; also en for the
 * "show both languages" shots), a keyboard audit,
 * a link crawl and the text-to-speech fallback check.
 *
 * Needs the production build served at http://localhost:4319/jlpt-study/ :
 *   npm run build && npx vite preview --port 4319 --strictPort
 * Run:
 *   npx tsx scripts/review/screenshots.ts < /dev/null
 * Options (all optional):
 *   --variants=zh-Hant-light-375,en-dark-1280   only these variants (default: all 12)
 *   --only=home,mock,017                        only scenes whose id, slug or number contains one of these
 *   --phases=shots,keyboard,links,tts           which parts to run (default: all); axe runs inside `shots`
 *   --no-axe                                    skip axe-core
 *   --jobs=4                                    variants in parallel
 *   --list                                      print the shot list and exit
 * Output: scripts/review/out/shots/<lang>-<theme>-<width>/<NNN>-<slug>.png, out/shots/index.json (measurements, axe),
 *         out/shots/shots.json (NNN-slug → route + state), out/audit/{keyboard,links,tts}.json
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { chromium, type Browser, type Page } from '@playwright/test'
import { toRomaji } from 'wanakana'
import {
  BASE,
  OUT,
  Tracker,
  allVariants,
  capture,
  data,
  meaningText,
  newContext,
  pad,
  parseArgs,
  pool,
  settle,
  tr,
  vocab,
  type Lang,
  type Setup,
  type Variant,
} from './ui/common.ts'
import { measureInPage, type Measure } from './ui/measure.ts'
import { keyboardAudit, linkAudit, ttsAudit } from './ui/audits.ts'

const args = parseArgs(process.argv.slice(2))
const SHOTS_DIR = join(OUT, 'shots')
const AUDIT_DIR = join(OUT, 'audit')

// ---------- scene registry ----------

export interface SceneCtx {
  page: Page
  v: Variant
  lang: Lang
  tracker: Tracker
  t: (key: string, vars?: Record<string, string | number>) => string
  goto: (route: string) => Promise<void>
  /** Load the app, reset the random generator, then open the route without a reload: the session seed is the same in every variant. */
  gotoSeeded: (route: string, seed?: number) => Promise<void>
  settle: () => Promise<void>
  shot: (slug: string, opts?: { mode?: 'page' | 'viewport'; scrollTo?: string; note?: string }) => Promise<void>
  browser: Browser
}

interface Scene {
  id: string
  setup?: Setup
  shots: [slug: string, route: string, state: string][]
  run: (s: SceneCtx) => Promise<void>
}

const scenes: Scene[] = []
const scene = (s: Scene) => scenes.push(s)
/** One route, one screenshot. */
const simple = (slug: string, route: string, state: string, setup?: Setup, opts?: { mode?: 'page' | 'viewport'; scrollTo?: string; before?: (s: SceneCtx) => Promise<void> }) =>
  scene({
    id: slug,
    setup,
    shots: [[slug, route, state]],
    run: async (s) => {
      await s.goto(route)
      if (opts?.before) await opts.before(s)
      await s.shot(slug, opts)
    },
  })

const Q = '[data-testid="question"]'
const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'] as const

// ---------- helpers for the interactive flows ----------

const plain = (page: Page, selector: string): Promise<string> =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const c = el.cloneNode(true) as HTMLElement
      c.querySelectorAll('rt').forEach((x) => x.remove())
      return (c.textContent ?? '').trim()
    })

const optionTexts = (page: Page): Promise<string[]> =>
  page.locator(`${Q} [data-testid^="option-"]`).evaluateAll((els) =>
    els.map((el) => {
      const c = (el.lastElementChild ?? el).cloneNode(true) as HTMLElement
      c.querySelectorAll('rt').forEach((x) => x.remove())
      return (c.textContent ?? '').trim()
    }),
  )

const instruction = async (page: Page): Promise<string> => ((await page.locator(`${Q} p`).first().textContent()) ?? '').trim()

async function waitQuestion(page: Page): Promise<string | 'summary'> {
  const summary = page.getByTestId('session-summary')
  await page.locator(Q).or(summary).first().waitFor({ timeout: 15_000 })
  if (await summary.isVisible()) return 'summary'
  return (await page.locator(Q).getAttribute('data-kind')) ?? 'mc'
}

/** Practice mode: choose an option, wait for the feedback. */
async function choose(page: Page, index: number): Promise<void> {
  await page.getByTestId(`option-${index}`).click()
  await page.getByTestId('feedback').waitFor()
}
async function next(page: Page): Promise<void> {
  const before = await page.locator(Q).evaluate((el) => el.textContent)
  await page.getByTestId('next').click()
  await page
    .waitForFunction(
      (prev) => {
        const q = document.querySelector('[data-testid="question"]')
        return !q || q.textContent !== prev || !document.querySelector('[data-testid="feedback"]')
      },
      before,
      { timeout: 5000 },
    )
    .catch(() => {})
}

/** Answer whatever practice question is showing, without screenshots. */
async function answerAny(page: Page): Promise<boolean> {
  const kind = await waitQuestion(page)
  if (kind === 'summary') return false
  if (kind === 'mc' || kind === 'order') {
    await choose(page, 0)
    await next(page)
  } else if (kind === 'type') {
    await page.getByTestId('reading-input').fill('aiueo')
    await page.getByTestId('reading-input').press('Enter')
    await page.getByTestId('feedback').waitFor()
    await next(page)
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
  return true
}

interface QInfo {
  kind: string
  ins: string
  passage: boolean
  notice: boolean
  textB: boolean
  player: boolean
  spoken: boolean
  length: number
}

/** Test mode (checkpoint, mock, placement): what kind of question each number is. */
async function testIndex(page: Page): Promise<QInfo[]> {
  const numbers = page.locator('[data-testid="test"] button[aria-current]')
  const n = await numbers.count()
  const out: QInfo[] = []
  for (let i = 0; i < n; i++) {
    await numbers.nth(i).click()
    out.push(
      await page.locator(Q).evaluate((q) => ({
        kind: q.getAttribute('data-kind') ?? '',
        ins: (q.querySelector('p')?.textContent ?? '').trim(),
        passage: !!q.querySelector('[data-testid="passage"]'),
        notice: !!q.querySelector('[data-testid="notice"]'),
        textB: [...q.querySelectorAll('[data-testid="passage"] p')].some((p) => p.textContent === 'B'),
        player: !!q.querySelector('[data-testid="player"]'),
        spoken: (q.textContent ?? '').includes('・・・'),
        length: (q.textContent ?? '').length,
      })),
    )
  }
  if (n > 0) await numbers.nth(0).click()
  return out
}

async function testGoto(page: Page, i: number): Promise<void> {
  await page.locator('[data-testid="test"] button[aria-current]').nth(i).click()
}

/** Answer every question of the running test section and hand it in. `pick(i)` gives the option for question i (null = leave blank). */
async function testAnswerAll(page: Page, pick: (i: number) => number | null): Promise<number> {
  const numbers = page.locator('[data-testid="test"] button[aria-current]')
  const n = await numbers.count()
  for (let i = 0; i < n; i++) {
    const choice = pick(i)
    if (choice === null) continue
    await numbers.nth(i).click()
    await page.getByTestId(`option-${choice}`).click()
  }
  await numbers.nth(n - 1).click()
  await page.getByTestId('finish').click()
  return n
}

/** On a result page: open "all answers" and read the right option of every question. */
async function readKey(page: Page): Promise<number[]> {
  await page.locator('details > summary').last().click()
  return page.locator('details > div > div').evaluateAll((rows) =>
    rows.map((row) => [...row.querySelectorAll('[data-testid^="option-"]')].findIndex((b) => b.getAttribute('data-correct') === 'true')),
  )
}

const keyCache = new Map<string, Promise<number[]>>()
/** The answer key of a seeded test, found by handing it in blank in a throw-away context. */
function probeKey(s: SceneCtx, name: string, route: string, seed: number, startTestId: string, sections: number): Promise<number[]> {
  let p = keyCache.get(name)
  if (!p) {
    p = (async () => {
      const context = await newContext(s.browser, s.v, {})
      try {
        const page = await context.newPage()
        page.setDefaultTimeout(20_000)
        const tracker = new Tracker(page)
        await page.goto(`${BASE}#/about`)
        await settle(page, tracker)
        await page.evaluate((x) => (window as unknown as { __resetRandom: (n: number) => void }).__resetRandom(x), seed)
        await page.evaluate((r) => (location.hash = r.slice(1)), route)
        await page.getByTestId(startTestId).click()
        for (let i = 0; i < sections; i++) {
          await page.getByTestId('test').waitFor()
          await testAnswerAll(page, () => null)
          if (i < sections - 1) await page.getByTestId('mock-continue').click()
        }
        await page.locator('details > summary').last().waitFor()
        return await readKey(page)
      } finally {
        await context.close()
      }
    })()
    keyCache.set(name, p)
    p.catch(() => keyCache.delete(name))
  }
  return p
}

const resetRandom = (page: Page, seed: number) => page.evaluate((x) => (window as unknown as { __resetRandom: (n: number) => void }).__resetRandom(x), seed)

// ---------- the scenes ----------

const n5 = vocab('N5')
const wordId = (word: string) => n5.find((v) => v.word === word)!.id
const readingFormats: [string, string, string][] = [
  ['short', 'N5', 'n5-rd-001'],
  ['medium', 'N5', 'n5-rd-005'],
  ['long', 'N3', 'n3-rd-011'],
  ['integrated', 'N2', 'n2-rd-011'],
  ['thematic', 'N2', 'n2-rd-013'],
  ['info', 'N5', 'n5-rd-008'],
  ['cloze', 'N5', 'n5-cz-001'],
]
const listeningFormats: [string, string, string][] = [
  ['task', 'N5', 'n5-ls-001'],
  ['point', 'N5', 'n5-ls-009'],
  ['summary', 'N3', 'n3-ls-017'],
  ['utterance', 'N5', 'n5-ls-016'],
  ['quick', 'N5', 'n5-ls-022'],
  ['integrated', 'N2', 'n2-ls-035'],
]

// Home, picker, learn
simple('home', '#/', 'home, language chosen, no progress, all levels unlocked (unlockAll: true)')
simple('home-default', '#/', 'home as a new learner sees it: language chosen, no progress, levels above N5 locked', { unlockAll: false })
simple('home-language-picker', '#/', 'first visit: language picker (lang: null)', { lang: null }, { mode: 'viewport' })
simple('home-progress', '#/', 'home with seeded progress: streak, due reviews, next step, badge, N4 unlocked by the checkpoint', { progress: 'seeded', unlockAll: false })
simple('learn', '#/learn', 'learn hub')

// Levels and tabs
for (const l of LEVELS) {
  simple(`level-${l}-vocab`, `#/level/${l}`, `${l} level page, vocabulary tab`)
  for (const tab of ['grammar', 'kanji', 'reading', 'listening']) simple(`level-${l}-${tab}`, `#/level/${l}?tab=${tab}`, `${l} level page, ${tab} tab`)
}
simple('level-N5-progress', '#/level/N5', 'N5 level page with seeded progress', { progress: 'seeded' })
simple('level-N4-locked', '#/level/N4', 'N4 locked (unlockAll off, no checkpoint passed)', { unlockAll: false })
simple('level-N5-kanji-false-friends', '#/level/N5?tab=kanji', 'N5 kanji tab with the false-friends list open', undefined, {
  before: async (s) => {
    await s.page.getByTestId('false-friends').locator('summary').click()
    await s.page.getByTestId('false-friends').scrollIntoViewIfNeeded()
  },
  scrollTo: '[data-testid="false-friends"]',
})

// Lessons, items
simple('vocab-lesson-N5-1', '#/level/N5/vocab/1', 'N5 vocabulary lesson 1')
simple('vocab-lesson-N5-7', '#/level/N5/vocab/7', 'N5 vocabulary lesson 7 (kanji words, furigana always)')
simple('vocab-lesson-N1-1', '#/level/N1/vocab/1', 'N1 vocabulary lesson 1')
simple('grammar-lesson-N5-1', '#/level/N5/grammar/1', 'N5 grammar lesson 1')
simple('grammar-lesson-N3-1', '#/level/N3/grammar/1', 'N3 grammar lesson 1')
simple('grammar-lesson-N1-1', '#/level/N1/grammar/1', 'N1 grammar lesson 1')
simple('grammar-point-N5', '#/grammar/n5-g-010', 'N5 grammar point 〜は〜にあります／います')
simple('grammar-point-N3', '#/grammar/n3-g-001', 'N3 grammar point 〜うちに')
simple('grammar-point-N1', '#/grammar/n1-g-001', 'N1 grammar point 〜や／〜や否や')
simple('kanji-lesson-N5-1', '#/level/N5/kanji/1', 'N5 kanji lesson 1')
simple('kanji-lesson-N1-1', '#/level/N1/kanji/1', 'N1 kanji lesson 1')
simple('kanji-page-N5', '#/kanji/n5-k-021', 'N5 kanji page 五 with stroke order')
simple('kanji-page-N1', '#/kanji/n1-k-010', 'N1 kanji page 価 with stroke order, note and Traditional form')
simple('word-verb', `#/word/${wordId('行く')}`, 'word page: verb 行く with its conjugation table')
simple('word-verb-ichidan', `#/word/${wordId('いる')}`, 'word page: group-2 verb いる')
simple('word-i-adjective', `#/word/${wordId('おいしい')}`, 'word page: i-adjective おいしい')
simple('word-na-adjective', `#/word/${wordId('元気')}`, 'word page: na-adjective 元気')
simple('word-noun', `#/word/${wordId('一緒')}`, 'word page: noun 一緒 (no conjugation)')

// Reading
for (const [f, l] of readingFormats) simple(`reading-list-${f}`, `#/level/${l}/reading/${f}`, `${l} reading list: ${f}`)
for (const [f, l, id] of readingFormats) simple(`reading-${f}`, `#/reading/${id}`, `${l} reading passage (${f}) ${id}, before answering`)
simple('reading-long-N1', '#/reading/n1-rd-011', 'N1 long reading passage n1-rd-011')
scene({
  id: 'reading-checked',
  shots: [['reading-short-checked', '#/reading/n5-rd-001', 'N5 short passage answered and checked: translation and glossary open']],
  run: async (s) => {
    await s.goto('#/reading/n5-rd-001')
    const cards = s.page.locator('[data-testid="reading-page"] [data-testid="option-0"]')
    for (let i = 0; i < (await cards.count()); i++) await cards.nth(i).click()
    await s.page.getByTestId('reading-check').click()
    await s.page.getByTestId('reading-score').waitFor()
    await s.page.locator('[data-testid="passage"] button[aria-expanded]').click()
    await s.page.locator('[data-testid="reading-page"] details > summary').first().click()
    await s.shot('reading-short-checked')
  },
})

// Listening
for (const [f, l] of listeningFormats) simple(`listening-list-${f}`, `#/level/${l}/listening/${f}`, `${l} listening list: ${f}`)
for (const [f, l, id] of listeningFormats) simple(`listening-${f}`, `#/listening/${id}`, `${l} listening item (${f}) ${id}, before answering`)
scene({
  id: 'listening-states',
  shots: [
    ['listening-task-playing', '#/listening/n5-ls-001', 'N5 listening item playing with the transcript open (current line highlighted)'],
    ['listening-task-answered', '#/listening/n5-ls-001', 'N5 listening item answered: feedback, translation open'],
  ],
  run: async (s) => {
    await s.goto('#/listening/n5-ls-001')
    await s.page.evaluate(() => ((window as unknown as { __holdSpeech: boolean }).__holdSpeech = true))
    await s.page.getByTestId('transcript-toggle').click()
    await s.page.getByTestId('play').click()
    await s.shot('listening-task-playing')
    await s.page.getByTestId('play').click()
    await s.page.getByTestId('option-0').click()
    await s.page.getByTestId('feedback').waitFor()
    await s.page.locator('[data-testid="feedback"] details > summary').click()
    await s.shot('listening-task-answered')
  },
})

// Kana
scene({
  id: 'kana',
  shots: [
    ['kana-chart-hiragana', '#/kana', 'kana chart, hiragana'],
    ['kana-chart-katakana', '#/kana', 'kana chart, katakana selected'],
    ['kana-detail', '#/kana', 'kana detail dialog あ with stroke order'],
    ['kana-detail-yoon', '#/kana', 'kana detail dialog きゃ (two characters)'],
  ],
  run: async (s) => {
    await s.goto('#/kana')
    await s.shot('kana-chart-hiragana')
    await s.page.getByRole('radiogroup', { name: s.t('kana.script') }).getByRole('radio').nth(1).click()
    await s.shot('kana-chart-katakana')
    await s.page.getByRole('radiogroup', { name: s.t('kana.script') }).getByRole('radio').nth(0).click()
    await s.page.getByTestId('kana-あ').click()
    await s.page.getByTestId('kana-detail').waitFor()
    await s.shot('kana-detail', { mode: 'viewport' })
    await s.page.keyboard.press('Escape')
    await s.page.getByTestId('kana-きゃ').click()
    await s.page.getByTestId('kana-detail').waitFor()
    await s.shot('kana-detail-yoon', { mode: 'viewport' })
  },
})
scene({
  id: 'kana-drill',
  shots: [
    ['kana-drill-setup', '#/kana/drill', 'kana drill setup'],
    ['kana-drill-question', '#/kana/drill', 'kana drill after pressing Start, default mode (read the kana)'],
    ['kana-drill-answered', '#/kana/drill', 'kana drill: after answering'],
    ['kana-drill-type', '#/kana/drill', 'kana drill after pressing Start, mode: type the romaji'],
    ['kana-drill-listen', '#/kana/drill', 'kana drill after pressing Start, mode: listen and choose'],
  ],
  run: async (s) => {
    await s.gotoSeeded('#/kana/drill', 11)
    await s.shot('kana-drill-setup')
    const start = async (slug: string, mode?: number): Promise<boolean> => {
      await s.gotoSeeded('#/kana/drill', 11)
      if (mode !== undefined) await s.page.getByRole('radiogroup', { name: s.t('kana.drill.mode') }).getByRole('radio').nth(mode).click()
      await resetRandom(s.page, 11)
      await s.page.getByTestId('kana-drill-start').click()
      const ok = await s.page
        .locator(Q)
        .waitFor({ timeout: 4000 })
        .then(() => true)
        .catch(() => false)
      await s.shot(slug, { note: ok ? undefined : 'no question rendered after Start' })
      return ok
    }
    if (await start('kana-drill-question')) {
      await choose(s.page, 0)
      await s.shot('kana-drill-answered')
    } else {
      // Keep the same NN-slug in every folder even when the drill cannot start.
      await s.shot('kana-drill-answered', { note: 'not reachable: no question rendered after Start' })
    }
    await start('kana-drill-type', 3)
    await start('kana-drill-listen', 2)
  },
})
scene({
  id: 'kana-test',
  shots: [
    ['kana-test-start', '#/kana/test', 'kana skip test: start'],
    ['kana-test-question', '#/kana/test', 'kana skip test: question 1'],
    ['kana-test-result', '#/kana/test', 'kana skip test: result (failed)'],
  ],
  run: async (s) => {
    await s.gotoSeeded('#/kana/test', 21)
    await s.shot('kana-test-start')
    await resetRandom(s.page, 21)
    await s.page.getByTestId('kana-test-start').click()
    await s.page.getByTestId('test').waitFor()
    await s.shot('kana-test-question')
    await testAnswerAll(s.page, () => 0)
    await s.page.getByTestId('kana-test-result').waitFor()
    await s.shot('kana-test-result')
  },
})

// Topics
simple('topic-pronunciation', '#/topic/pronunciation?level=N5', 'topic: pronunciation (N5)')
simple('topic-pronunciation-pitch', '#/topic/pronunciation?level=N5', 'topic: pronunciation, scrolled to the pitch-accent diagrams', undefined, { scrollTo: '[data-testid="pitch"]', mode: 'viewport' })
simple('topic-numbers', '#/topic/numbers?level=N5', 'topic: numbers (N5)')
simple('topic-numbers-table', '#/topic/numbers?level=N5', 'topic: numbers, scrolled to the first big table', undefined, { scrollTo: 'main table', mode: 'viewport' })
simple('topic-keigo-N5', '#/topic/keigo?level=N5', 'topic: keigo (N5)')
simple('topic-keigo-N1', '#/topic/keigo?level=N1', 'topic: keigo (N1)')
simple('topic-particles-N5', '#/topic/particles?level=N5', 'topic: particles (N5)')
simple('topic-particles-N1', '#/topic/particles?level=N1', 'topic: particles (N1)')
simple('topic-yojijukugo-N1', '#/topic/yojijukugo?level=N1', 'topic: four-character idioms (N1)')
simple('topic-onomatopoeia-N3', '#/topic/onomatopoeia?level=N3', 'topic: onomatopoeia (N3)')
simple('topic-sentence-basics', '#/topic/sentence-basics', 'topic: sentence basics (N5)')
simple('topic-giving-receiving-N4', '#/topic/giving-receiving?level=N4', 'topic: giving and receiving (N4)')
simple('topic-particles-done', '#/topic/particles?level=N5', 'topic: particles (N5) with the drill passed, scrolled to the drill card', { progress: 'seeded' }, { scrollTo: '[data-testid="topic-drill"]', mode: 'viewport' })
scene({
  id: 'topic-drill',
  shots: [
    ['topic-drill-question', '#/topic/particles/drill/N5', 'topic drill (particles N5): question 1'],
    ['topic-drill-answered', '#/topic/particles/drill/N5', 'topic drill: after answering question 1'],
    ['topic-drill-summary', '#/topic/particles/drill/N5', 'topic drill: summary with missed questions'],
  ],
  run: async (s) => {
    await s.gotoSeeded('#/topic/particles/drill/N5', 31)
    await s.page.locator(Q).waitFor()
    await s.shot('topic-drill-question')
    await choose(s.page, 0)
    await s.shot('topic-drill-answered')
    await next(s.page)
    for (let i = 0; i < 40 && (await answerAny(s.page)); i++);
    await s.shot('topic-drill-summary')
  },
})

// Guide, path, conjugation
simple('guide-N5', '#/guide/N5', 'test guide N5')
simple('guide-N2', '#/guide/N2', 'test guide N2')
simple('guide-N1', '#/guide/N1', 'test guide N1')
simple('path-N5', '#/path/N5', 'study path N5 (no progress)')
simple('path-N1', '#/path/N1', 'study path N1')
simple('path-N5-progress', '#/path/N5', 'study path N5 with seeded progress', { progress: 'seeded' })
// "Continue" names the next step with a subtitle in the other language, on a filled button (axe in both languages).
simple('path-N5-both-languages', '#/path/N5', 'study path N5, seeded progress, "show both languages" on', { progress: 'seeded', settings: { showBoth: true } })
simple('conjugation', '#/conjugation', 'conjugation reference')
simple('conjugation-tables', '#/conjugation', 'conjugation reference, scrolled to the irregular-verb table', undefined, { scrollTo: '[data-testid="irregular-table"]', mode: 'viewport' })
simple('conj-drill-setup', '#/conjugation/drill', 'conjugation drill setup (no answers yet)')
simple('conj-drill-setup-progress', '#/conjugation/drill', 'conjugation drill setup with the accuracy table', { progress: 'seeded' })
scene({
  id: 'conj-drill-type',
  setup: { drill: { kinds: ['type'], size: 10 } },
  shots: [
    ['conj-drill-type', '#/conjugation/drill/run', 'conjugation drill: typed question'],
    ['conj-drill-type-wrong', '#/conjugation/drill/run', 'conjugation drill: typed answer wrong, rule shown'],
  ],
  run: async (s) => {
    await s.gotoSeeded('#/conjugation/drill/run', 41)
    await s.page.locator(Q).waitFor()
    await s.shot('conj-drill-type')
    await s.page.getByTestId('reading-input').pressSequentially('tabemasu')
    await s.page.getByTestId('reading-input').press('Enter')
    await s.page.getByTestId('feedback').waitFor()
    await s.shot('conj-drill-type-wrong')
  },
})
scene({
  id: 'conj-drill-mc',
  setup: { drill: { kinds: ['mc'], size: 10 } },
  shots: [
    ['conj-drill-mc', '#/conjugation/drill/run', 'conjugation drill: multiple choice'],
    ['conj-drill-mc-answered', '#/conjugation/drill/run', 'conjugation drill: multiple choice answered'],
  ],
  run: async (s) => {
    await s.gotoSeeded('#/conjugation/drill/run', 42)
    await s.page.locator(Q).waitFor()
    await s.shot('conj-drill-mc')
    await choose(s.page, 0)
    await s.shot('conj-drill-mc-answered')
  },
})
scene({
  id: 'conj-drill-group',
  setup: { drill: { kinds: ['group'], size: 10 } },
  shots: [['conj-drill-group', '#/conjugation/drill/run', 'conjugation drill: which group is this verb']],
  run: async (s) => {
    await s.gotoSeeded('#/conjugation/drill/run', 43)
    await s.page.locator(Q).waitFor()
    await s.shot('conj-drill-group')
  },
})

// Practice: vocabulary session with every question kind
scene({
  id: 'practice-vocab',
  shots: [
    ['practice-mc-before', '#/practice/N5/vocab/7', 'vocab practice: multiple choice (word → meaning), unanswered'],
    ['practice-mc-correct', '#/practice/N5/vocab/7', 'vocab practice: multiple choice answered right'],
    ['practice-mc-reverse-before', '#/practice/N5/vocab/7', 'vocab practice: multiple choice (meaning → word), unanswered'],
    ['practice-mc-wrong', '#/practice/N5/vocab/7', 'vocab practice: multiple choice answered wrong'],
    ['practice-type-empty', '#/practice/N5/vocab/7', 'vocab practice: typed reading, empty'],
    ['practice-type-filled', '#/practice/N5/vocab/7', 'vocab practice: typed reading, kana entered'],
    ['practice-type-correct', '#/practice/N5/vocab/7', 'vocab practice: typed reading right'],
    ['practice-type-wrong', '#/practice/N5/vocab/7', 'vocab practice: typed reading wrong'],
    ['practice-listen-before', '#/practice/N5/vocab/7', 'vocab practice: listening question, unanswered'],
    ['practice-listen-after', '#/practice/N5/vocab/7', 'vocab practice: listening question answered'],
    ['practice-flash-front', '#/practice/N5/vocab/7', 'vocab practice: flashcard front'],
    ['practice-flash-back', '#/practice/N5/vocab/7', 'vocab practice: flashcard back with the four grades'],
    ['practice-match-start', '#/practice/N5/vocab/7', 'vocab practice: matching, start'],
    ['practice-match-progress', '#/practice/N5/vocab/7', 'vocab practice: matching, two pairs done and one word selected'],
    ['practice-match-done', '#/practice/N5/vocab/7', 'vocab practice: matching finished'],
    ['practice-summary', '#/practice/N5/vocab/7', 'vocab practice: session summary with missed words'],
  ],
  run: async (s) => {
    const { page, lang, t } = s
    const items = n5.filter((v) => v.lesson === 7)
    const done = new Set<string>()
    const once = async (slug: string) => {
      if (done.has(slug)) return false
      done.add(slug)
      await s.shot(slug)
      return true
    }
    await s.gotoSeeded('#/practice/N5/vocab/7', 51)
    for (let i = 0; i < 20; i++) {
      const kind = await waitQuestion(page)
      if (kind === 'summary') break
      if (kind === 'mc') {
        const ins = await instruction(page)
        const texts = await optionTexts(page)
        if (ins === t('q.ja2m')) {
          const word = await plain(page, `${Q} .mb-5 [lang="ja"]`)
          const item = items.find((x) => x.word === word)
          const right = Math.max(0, item ? texts.indexOf(meaningText(item, lang)) : 0)
          await once('practice-mc-before')
          await choose(page, right)
          await once('practice-mc-correct')
        } else if (ins === t('q.m2ja')) {
          const meaning = await plain(page, `${Q} .mb-5`)
          const item = items.find((x) => meaningText(x, lang) === meaning)
          const right = Math.max(0, item ? texts.indexOf(item.word) : 0)
          await once('practice-mc-reverse-before')
          await choose(page, (right + 1) % texts.length)
          await once('practice-mc-wrong')
        } else {
          const spoken = await page.evaluate(() => (window as unknown as { __spoken: string[] }).__spoken.at(-1) ?? '')
          const item = items.find((x) => x.reading === spoken)
          const right = Math.max(0, item ? texts.indexOf(meaningText(item, lang)) : 0)
          await once('practice-listen-before')
          await choose(page, right)
          await once('practice-listen-after')
        }
        await next(page)
      } else if (kind === 'type') {
        const word = await plain(page, '[data-testid="type-word"] [lang="ja"]')
        const item = items.find((x) => x.word === word)
        const input = page.getByTestId('reading-input')
        if (!done.has('practice-type-correct')) {
          await once('practice-type-empty')
          await input.pressSequentially(toRomaji(item?.reading ?? 'あ'))
          await once('practice-type-filled')
          await input.press('Enter')
          await page.getByTestId('feedback').waitFor()
          await once('practice-type-correct')
        } else {
          await input.pressSequentially('aiueo')
          await input.press('Enter')
          await page.getByTestId('feedback').waitFor()
          await once('practice-type-wrong')
        }
        await next(page)
      } else if (kind === 'flash') {
        await once('practice-flash-front')
        await page.getByTestId('flash-flip').click()
        await page.getByTestId('grade-4').waitFor()
        const first = await once('practice-flash-back')
        await page.getByTestId(first ? 'grade-4' : 'grade-1').click()
      } else if (kind === 'match') {
        const ids = await page.locator('[data-testid^="match-left-"]').evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')!.replace('match-left-', '')))
        await once('practice-match-start')
        for (const [i2, id] of ids.entries()) {
          await page.getByTestId(`match-left-${id}`).click()
          if (i2 === 2) await once('practice-match-progress')
          await page.getByTestId(`match-right-${id}`).click()
        }
        await page.getByTestId('next').waitFor()
        await once('practice-match-done')
        await page.getByTestId('next').click()
      }
    }
    await page.getByTestId('session-summary').waitFor()
    await s.shot('practice-summary')
  },
})

// Practice: grammar (blank, ordering ★, pattern) and kanji
scene({
  id: 'practice-grammar',
  shots: [
    ['practice-fill-before', '#/practice/N5/grammar/1', 'grammar practice: choose for the blank, unanswered'],
    ['practice-fill-after', '#/practice/N5/grammar/1', 'grammar practice: blank answered, full sentence and grammar summary'],
    ['practice-order-before', '#/practice/N5/grammar/1', 'grammar practice: ordering ★ question, unanswered'],
    ['practice-order-after', '#/practice/N5/grammar/1', 'grammar practice: ordering ★ answered, pieces in place'],
    ['practice-pattern-before', '#/practice/N5/grammar/1', 'grammar practice: what does this pattern mean'],
    ['practice-pattern-after', '#/practice/N5/grammar/1', 'grammar practice: pattern question answered'],
  ],
  run: async (s) => {
    const { page, t } = s
    const done = new Set<string>()
    await s.gotoSeeded('#/practice/N5/grammar/1', 52)
    for (let i = 0; i < 20 && done.size < 3; i++) {
      const kind = await waitQuestion(page)
      if (kind === 'summary') break
      const ins = await instruction(page)
      const group = kind === 'order' ? 'order' : ins === t('q.pattern') ? 'pattern' : 'fill'
      if (done.has(group)) {
        await answerAny(page)
        continue
      }
      done.add(group)
      await s.shot(`practice-${group}-before`)
      await choose(page, 0)
      await s.shot(`practice-${group}-after`)
      await next(page)
    }
  },
})
scene({
  id: 'practice-kanji',
  shots: [
    ['practice-kanji-meaning', '#/practice/N5/kanji/1', 'kanji practice: what does this kanji mean'],
    ['practice-kanji-meaning-after', '#/practice/N5/kanji/1', 'kanji practice: meaning question answered'],
    ['practice-kanji-word', '#/practice/N5/kanji/1', 'kanji practice: the kanji in a word (reading, writing or missing kanji)'],
    ['practice-kanji-word-after', '#/practice/N5/kanji/1', 'kanji practice: word question answered'],
  ],
  run: async (s) => {
    const { page, t } = s
    const done = new Set<string>()
    await s.gotoSeeded('#/practice/N5/kanji/1', 53)
    for (let i = 0; i < 25 && done.size < 2; i++) {
      const kind = await waitQuestion(page)
      if (kind === 'summary') break
      const group = (await instruction(page)) === t('q.kanjiMeaning') ? 'meaning' : 'word'
      if (done.has(group)) {
        await answerAny(page)
        continue
      }
      done.add(group)
      await s.shot(`practice-kanji-${group}`)
      await choose(page, 0)
      await s.shot(`practice-kanji-${group}-after`)
      await next(page)
    }
  },
})

// Review and mistakes
simple('review-empty', '#/review', 'review: nothing due')
scene({
  id: 'review-due',
  setup: { progress: 'seeded' },
  shots: [
    ['review-due', '#/review', 'review: cards due (seeded progress)'],
    ['review-session', '#/review', 'review session: first card'],
  ],
  run: async (s) => {
    await s.gotoSeeded('#/review', 61)
    await s.page.getByTestId('review-start').waitFor()
    await s.shot('review-due')
    await resetRandom(s.page, 61)
    await s.page.getByTestId('review-start').click()
    await s.page.locator(Q).waitFor()
    await s.shot('review-session')
  },
})
simple('mistakes-empty', '#/mistakes', 'mistakes: empty list')
simple('mistakes-list', '#/mistakes', 'mistakes: list with words, grammar and a conjugation (seeded)', { progress: 'seeded' })
scene({
  id: 'mistakes-practice',
  setup: { progress: 'seeded' },
  shots: [['mistakes-practice', '#/mistakes/practice', 'mistakes practice: first question']],
  run: async (s) => {
    await s.gotoSeeded('#/mistakes/practice', 62)
    await s.page.locator(Q).waitFor()
    await s.shot('mistakes-practice')
  },
})

// Checkpoint
scene({
  id: 'checkpoint',
  shots: [
    ['checkpoint-start', '#/checkpoint/N5', 'checkpoint N5: start page'],
    ['checkpoint-question', '#/checkpoint/N5', 'checkpoint N5: question 1'],
    ['checkpoint-question-answered', '#/checkpoint/N5', 'checkpoint N5: question 1 with a choice selected'],
    ['checkpoint-reading', '#/checkpoint/N5', 'checkpoint N5: reading passage question'],
    ['checkpoint-result-fail', '#/checkpoint/N5', 'checkpoint N5: result, failed (about half right)'],
    ['checkpoint-result-pass', '#/checkpoint/N5', 'checkpoint N5: result, passed (badge, N4 unlocked)'],
    ['checkpoint-result-answers', '#/checkpoint/N5', 'checkpoint N5: result with all answers open'],
  ],
  run: async (s) => {
    const { page } = s
    const key = await probeKey(s, 'checkpoint-N5', '#/checkpoint/N5', 71, 'checkpoint-start', 1)
    await s.gotoSeeded('#/checkpoint/N5', 71)
    await s.shot('checkpoint-start')
    await resetRandom(page, 71)
    await page.getByTestId('checkpoint-start').click()
    await page.getByTestId('test').waitFor()
    await s.shot('checkpoint-question')
    await page.getByTestId('option-1').click()
    await s.shot('checkpoint-question-answered')
    const index = await testIndex(page)
    const reading = index.findIndex((q) => q.passage)
    if (reading >= 0) {
      await testGoto(page, reading)
      await s.shot('checkpoint-reading')
    }
    const n = await testAnswerAll(page, (i) => (i % 2 === 0 ? key[i] : (key[i] + 1) % 4))
    await page.getByTestId('checkpoint-result').waitFor()
    await s.shot('checkpoint-result-fail', { note: `${n} questions, key ${key.length}` })
    await resetRandom(page, 71)
    await page.getByTestId('checkpoint-retake').click()
    await page.getByTestId('test').waitFor()
    await testAnswerAll(page, (i) => (i % 8 === 7 ? (key[i] + 1) % 4 : key[i]))
    await page.getByTestId('checkpoint-result').waitFor()
    await s.shot('checkpoint-result-pass')
    await page.locator('details > summary').last().click()
    await s.shot('checkpoint-result-answers', { scrollTo: 'details' })
  },
})
scene({
  id: 'checkpoint-timer',
  setup: { settings: { timer: true } },
  shots: [['checkpoint-question-timer', '#/checkpoint/N1', 'final checkpoint N1: question 1 with the countdown on']],
  run: async (s) => {
    await s.gotoSeeded('#/checkpoint/N1', 72)
    await resetRandom(s.page, 72)
    await s.page.getByTestId('checkpoint-start').click()
    await s.page.getByTestId('test').waitFor()
    await s.shot('checkpoint-question-timer')
  },
})

// Placement
scene({
  id: 'placement',
  shots: [
    ['placement-start', '#/placement', 'placement test: start'],
    ['placement-question', '#/placement', 'placement test: question 1'],
    ['placement-result', '#/placement', 'placement test: result'],
  ],
  run: async (s) => {
    const { page } = s
    const key = await probeKey(s, 'placement', '#/placement', 81, 'placement-start', 1)
    await s.gotoSeeded('#/placement', 81)
    await page.getByTestId('placement-start').waitFor()
    await s.shot('placement-start')
    await resetRandom(page, 81)
    await page.getByTestId('placement-start').click()
    await page.getByTestId('test').waitFor()
    await s.shot('placement-question')
    // Right on the first two levels, mostly wrong after that.
    await testAnswerAll(page, (i) => (i < 18 ? key[i] : i % 3 === 0 ? key[i] : (key[i] + 1) % 4))
    await page.getByTestId('placement-result').waitFor()
    await s.shot('placement-result')
  },
})

// Mock exams
scene({
  id: 'mock-N5',
  shots: [
    ['mock-N5-start', '#/mock/N5', 'mock exam N5: start page with the plan'],
    ['mock-N5-s1-q1', '#/mock/N5', 'mock N5 section 1 (vocabulary): question 1 with the countdown'],
    ['mock-N5-s1-q1-selected', '#/mock/N5', 'mock N5 section 1: question 1 with a choice selected'],
    ['mock-N5-section-break', '#/mock/N5', 'mock N5: between two sections'],
    ['mock-N5-s2-q1', '#/mock/N5', 'mock N5 section 2 (grammar, reading): question 1'],
    ['mock-N5-s2-order', '#/mock/N5', 'mock N5 section 2: sentence-ordering ★ question'],
    ['mock-N5-s2-cloze', '#/mock/N5', 'mock N5 section 2: text-grammar (numbered blank) question'],
    ['mock-N5-s2-reading', '#/mock/N5', 'mock N5 section 2: reading passage question'],
    ['mock-N5-s2-info', '#/mock/N5', 'mock N5 section 2: information-retrieval question (notice)'],
    ['mock-N5-s3-q1', '#/mock/N5', 'mock N5 section 3 (listening): question 1 with the player'],
    ['mock-N5-s3-spoken', '#/mock/N5', 'mock N5 section 3: quick-response question (choices only heard)'],
    ['mock-N5-result', '#/mock/N5', 'mock N5: result (passed), scores by section and type'],
    ['mock-N5-result-answers', '#/mock/N5', 'mock N5: result with all answers open'],
  ],
  run: async (s) => {
    const { page } = s
    const key = await probeKey(s, 'mock-N5', '#/mock/N5', 91, 'mock-start', 3)
    await s.gotoSeeded('#/mock/N5', 91)
    await page.getByTestId('mock-start').waitFor()
    await s.shot('mock-N5-start')
    await resetRandom(page, 91)
    await page.getByTestId('mock-start').click()
    let offset = 0
    for (let sec = 0; sec < 3; sec++) {
      await page.getByTestId('test').waitFor()
      if (sec === 0) {
        await s.shot('mock-N5-s1-q1')
        await page.getByTestId('option-2').click()
        await s.shot('mock-N5-s1-q1-selected')
      } else if (sec === 1) {
        await s.shot('mock-N5-s2-q1')
        const index = await testIndex(page)
        const targets: [string, number][] = [
          ['mock-N5-s2-order', index.findIndex((q) => q.kind === 'order')],
          ['mock-N5-s2-cloze', index.findIndex((q) => q.ins === s.t('q.cloze'))],
          ['mock-N5-s2-reading', index.findIndex((q) => q.passage && !q.notice && q.ins !== s.t('q.cloze'))],
          ['mock-N5-s2-info', index.findIndex((q) => q.notice)],
        ]
        for (const [slug, i] of targets) {
          if (i < 0) continue
          await testGoto(page, i)
          await s.shot(slug)
        }
      } else {
        await s.shot('mock-N5-s3-q1')
        const index = await testIndex(page)
        const spoken = index.findIndex((q) => q.spoken)
        if (spoken >= 0) {
          await testGoto(page, spoken)
          await s.shot('mock-N5-s3-spoken')
        }
      }
      const base = offset
      offset += await testAnswerAll(page, (i) => (i % 7 === 6 ? (key[base + i] + 1) % 4 : key[base + i]))
      if (sec < 2) {
        await page.getByTestId('mock-continue').waitFor()
        if (sec === 0) await s.shot('mock-N5-section-break')
        await page.getByTestId('mock-continue').click()
      }
    }
    await page.getByTestId('mock-result').waitFor()
    await s.shot('mock-N5-result', { note: `answered ${offset}, key ${key.length}` })
    await page.locator('details > summary').last().click()
    await s.shot('mock-N5-result-answers', { scrollTo: 'details' })
  },
})
scene({
  id: 'mock-N1',
  shots: [
    ['mock-N1-start', '#/mock/N1', 'mock exam N1: start page with the plan'],
    ['mock-N1-s1-q1', '#/mock/N1', 'mock N1 section 1 (language knowledge, reading): question 1'],
    ['mock-N1-s1-usage', '#/mock/N1', 'mock N1 section 1: usage question (four sentences)'],
    ['mock-N1-s1-reading-long', '#/mock/N1', 'mock N1 section 1: the longest reading question'],
    ['mock-N1-s1-integrated', '#/mock/N1', 'mock N1 section 1: integrated reading (texts A and B)'],
    ['mock-N1-s2-q1', '#/mock/N1', 'mock N1 section 2 (listening): question 1'],
    ['mock-N1-s2-integrated', '#/mock/N1', 'mock N1 section 2: last listening question (integrated)'],
    ['mock-N1-result', '#/mock/N1', 'mock N1: result (failed)'],
  ],
  run: async (s) => {
    const { page } = s
    await s.gotoSeeded('#/mock/N1', 92)
    await page.getByTestId('mock-start').waitFor()
    await s.shot('mock-N1-start')
    await resetRandom(page, 92)
    await page.getByTestId('mock-start').click()
    await page.getByTestId('test').waitFor()
    await s.shot('mock-N1-s1-q1')
    const index = await testIndex(page)
    const usage = index.findIndex((q) => q.ins === s.t('q.usage'))
    let longest = -1
    index.forEach((q, i) => {
      if (q.passage && !q.textB && !q.notice && (longest < 0 || q.length > index[longest].length)) longest = i
    })
    const integrated = index.findIndex((q) => q.textB)
    for (const [slug, i] of [
      ['mock-N1-s1-usage', usage],
      ['mock-N1-s1-reading-long', longest],
      ['mock-N1-s1-integrated', integrated],
    ] as const) {
      if (i < 0) continue
      await testGoto(page, i)
      await s.shot(slug)
    }
    await testAnswerAll(page, (i) => (i % 3 === 0 ? 0 : null))
    await page.getByTestId('mock-continue').click()
    await page.getByTestId('test').waitFor()
    await s.shot('mock-N1-s2-q1')
    const n = await page.locator('[data-testid="test"] button[aria-current]').count()
    await testGoto(page, n - 1)
    await s.shot('mock-N1-s2-integrated')
    await testAnswerAll(page, (i) => (i % 2 === 0 ? 1 : null))
    await page.getByTestId('mock-result').waitFor()
    await s.shot('mock-N1-result')
  },
})

// Search
simple('search-empty', '#/search', 'search: empty')
simple('search-kana', `#/search?q=${encodeURIComponent('たべる')}`, 'search: kana query たべる')
simple('search-kanji', `#/search?q=${encodeURIComponent('食')}`, 'search: kanji query 食')
simple('search-chinese', `#/search?q=${encodeURIComponent('學生')}`, 'search: Chinese query 學生')
simple('search-english', '#/search?q=eat', 'search: English query eat')
simple('search-romaji', '#/search?q=taberu', 'search: romaji query taberu')
simple('search-none', '#/search?q=zzqqxx', 'search: no results')

// Settings, about, 404
simple('settings', '#/settings', 'settings: all controls')
simple('settings-system-theme', '#/settings', 'settings with theme "system" (follows the emulated colour scheme)', { settings: { theme: 'system' } })
simple('about', '#/about', 'about page')
simple('not-found', '#/this/route/does-not-exist', '404 view')
simple('not-found-level', '#/level/N9', 'unknown level → 404 view')
simple('grammar-not-found', '#/grammar/n5-g-999', 'unknown grammar point')

// Furigana modes, romaji, both languages
scene({
  id: 'furigana-tap',
  setup: { settings: { furigana: 'tap' } },
  shots: [
    ['vocab-lesson-furigana-tap', '#/level/N5/vocab/7', 'vocabulary lesson, furigana on tap (hidden until tapped)'],
    ['vocab-lesson-furigana-tapped', '#/level/N5/vocab/7', 'vocabulary lesson, furigana on tap: first word and example tapped'],
    ['grammar-point-furigana-tap', '#/grammar/n5-g-010', 'grammar point, furigana on tap'],
  ],
  run: async (s) => {
    await s.goto('#/level/N5/vocab/7')
    await s.shot('vocab-lesson-furigana-tap')
    const tappable = s.page.locator('main .cursor-pointer')
    for (let i = 0; i < Math.min(3, await tappable.count()); i++) await tappable.nth(i).click()
    await s.shot('vocab-lesson-furigana-tapped')
    await s.goto('#/grammar/n5-g-010')
    await s.shot('grammar-point-furigana-tap')
  },
})
simple('vocab-lesson-furigana-hidden', '#/level/N5/vocab/7', 'vocabulary lesson, furigana hidden', { settings: { furigana: 'hidden' } })
simple('grammar-point-furigana-hidden', '#/grammar/n5-g-010', 'grammar point, furigana hidden', { settings: { furigana: 'hidden' } })
simple('vocab-lesson-romaji', '#/level/N5/vocab/7', 'vocabulary lesson, romaji on', { settings: { romaji: true } })
simple('grammar-point-romaji', '#/grammar/n5-g-010', 'grammar point, romaji on', { settings: { romaji: true } })
simple('grammar-point-both-languages', '#/grammar/n5-g-010', 'grammar point, "show both languages" on', { settings: { showBoth: true } })
simple('vocab-lesson-both-languages', '#/level/N5/vocab/7', 'vocabulary lesson, "show both languages" on', { settings: { showBoth: true } })
simple('topic-both-languages', '#/topic/particles?level=N5', 'topic page, "show both languages" on', { settings: { showBoth: true } })

// ---------- registry ----------

interface ShotDef {
  nn: string
  slug: string
  route: string
  state: string
  scene: string
  setup: Setup
}
const SHOTS: ShotDef[] = []
for (const sc of scenes) for (const [slug, route, state] of sc.shots) SHOTS.push({ nn: pad(SHOTS.length + 1), slug, route, state, scene: sc.id, setup: sc.setup ?? {} })
const bySlug = new Map(SHOTS.map((x) => [x.slug, x]))
if (bySlug.size !== SHOTS.length) throw new Error('duplicate shot slug')

// ---------- runner ----------

interface ShotResult extends Measure {
  file: string
  capturedHeight: number
  clippedTo4: boolean
  console: string[]
  failed: string[]
  expected: { lang: string | null; dark: boolean }
  /** The app rendered nothing (no <main>): it crashed. */
  blank: boolean
  note?: string
  axe?: AxeViolation[]
  axeIncomplete?: { id: string; nodes: number }[]
}
interface AxeViolation {
  id: string
  impact: string | null | undefined
  help: string
  nodes: { target: string; html: string; summary?: string; contrast?: Record<string, unknown> }[]
  nodeCount: number
}

interface VariantResult {
  variant: string
  finishedAt: string
  shots: Record<string, ShotResult>
  errors: { scene: string; error: string }[]
  missing: string[]
}

const NOT_FOUND_KEYS = ['common.notFound', 'grammar.notFound', 'conj.word.notFound', 'common.error']

async function runVariant(browser: Browser, v: Variant, selected: Scene[], withAxe: boolean): Promise<VariantResult> {
  const dir = join(SHOTS_DIR, v.name)
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'measure.json')
  const prev: VariantResult | undefined = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as VariantResult) : undefined
  const result: VariantResult = { variant: v.name, finishedAt: '', shots: prev?.shots ?? {}, errors: [], missing: [] }
  for (const sc of selected) {
    // axe runs at 375 px in Chinese, and also in English where "show both languages" adds a subtitle
    // in the other language (grey on the page, white on a filled button).
    const axeHere = withAxe && v.width === 375 && (v.lang === 'zh-Hant' || sc.setup?.settings?.showBoth === true)
    const context = await newContext(browser, v, sc.setup ?? {})
    const page = await context.newPage()
    page.setDefaultTimeout(20_000)
    const tracker = new Tracker(page)
    const uiLang: Lang = sc.setup?.lang === null ? v.lang : (sc.setup?.lang ?? v.lang)
    const s: SceneCtx = {
      page,
      v,
      lang: uiLang,
      tracker,
      browser,
      t: (key, vars) => tr(uiLang, key, vars),
      settle: () => settle(page, tracker),
      goto: async (route) => {
        // A crashed app does not react to a hash change: leave the document first.
        if (page.url() !== 'about:blank' && !(await page.locator('main').count())) await page.goto('about:blank')
        await page.goto(BASE + route)
        await settle(page, tracker)
      },
      gotoSeeded: async (route, seed = 1) => {
        if (page.url() !== 'about:blank' && !(await page.locator('main').count())) await page.goto('about:blank')
        await page.goto(`${BASE}#/about`)
        await settle(page, tracker)
        await resetRandom(page, seed)
        await page.evaluate((r) => (location.hash = r.slice(1)), route)
        await settle(page, tracker)
      },
      shot: async (slug, opts = {}) => {
        const def = bySlug.get(slug)
        if (!def) throw new Error(`undeclared shot ${slug}`)
        await settle(page, tracker)
        await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: 'instant' }))
        const m = await page.evaluate(measureInPage, { W: v.width, uiLang })
        const hasMain = (await page.locator('main').count()) > 0
        const mainText = hasMain ? await page.locator('main').innerText({ timeout: 2000 }).catch(() => '') : ''
        m.notFound = NOT_FOUND_KEYS.some((k) => mainText.includes(tr(uiLang, k)))
        const blank = !hasMain
        const name = `${def.nn}-${slug}.png`
        const cap = await capture(page, v, join(dir, name), opts.mode ?? 'page', opts.scrollTo)
        const log = tracker.take()
        // Service workers are blocked on purpose in these runs; that warning is ours, not the app's.
        log.console = log.console.filter((m) => !m.includes('Service Worker registration blocked by Playwright'))
        const entry: ShotResult = {
          file: `${v.name}/${name}`,
          ...m,
          capturedHeight: cap.capturedHeight,
          clippedTo4: cap.clippedTo4,
          console: log.console,
          failed: log.failed,
          expected: { lang: uiLang, dark: v.theme === 'dark' },
          blank,
          note: opts.note,
        }
        if (axeHere) {
          await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: 'instant' }))
          try {
            const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
            entry.axe = axe.violations.map((viol) => ({
              id: viol.id,
              impact: viol.impact,
              help: viol.help,
              nodeCount: viol.nodes.length,
              nodes: viol.nodes.slice(0, 8).map((n) => {
                const d = (n.any[0]?.data ?? n.all[0]?.data ?? n.none[0]?.data) as Record<string, unknown> | undefined
                return {
                  target: n.target.join(' '),
                  html: n.html.slice(0, 220),
                  summary: n.failureSummary?.replace(/\s+/g, ' ').slice(0, 200),
                  contrast: viol.id === 'color-contrast' && d ? { fg: d.fgColor, bg: d.bgColor, ratio: d.contrastRatio, size: d.fontSize, weight: d.fontWeight, need: d.expectedContrastRatio } : undefined,
                }
              }),
            }))
            entry.axeIncomplete = axe.incomplete.map((i) => ({ id: i.id, nodes: i.nodes.length }))
          } catch (e) {
            entry.axe = [{ id: 'axe-error', impact: null, help: String(e).slice(0, 200), nodes: [], nodeCount: 0 }]
          }
          tracker.take()
        }
        result.shots[`${def.nn}-${slug}`] = entry
        if (opts.scrollTo) await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: 'instant' }))
      },
    }
    try {
      await sc.run(s)
    } catch (e) {
      result.errors.push({ scene: sc.id, error: String(e instanceof Error ? (e.stack ?? e.message) : e).slice(0, 900) })
      console.log(`  ! ${v.name} ${sc.id}: ${String(e).split('\n')[0].slice(0, 200)}`)
    } finally {
      await context.close()
    }
  }
  result.missing = SHOTS.filter((x) => selected.some((sc) => sc.id === x.scene) && !result.shots[`${x.nn}-${x.slug}`]).map((x) => `${x.nn}-${x.slug}`)
  result.finishedAt = new Date().toISOString()
  writeFileSync(file, JSON.stringify(result))
  return result
}

function writeIndex(): void {
  const variants: Record<string, VariantResult> = {}
  for (const d of readdirSync(SHOTS_DIR, { withFileTypes: true })) {
    const f = join(SHOTS_DIR, d.name, 'measure.json')
    if (d.isDirectory() && existsSync(f)) variants[d.name] = JSON.parse(readFileSync(f, 'utf8')) as VariantResult
  }
  writeFileSync(join(SHOTS_DIR, 'shots.json'), JSON.stringify(SHOTS.map(({ nn, slug, route, state, setup }) => ({ id: `${nn}-${slug}`, route, state, setup })), null, 1))
  writeFileSync(join(SHOTS_DIR, 'index.json'), JSON.stringify({ generatedAt: new Date().toISOString(), base: BASE, shots: SHOTS.map(({ nn, slug, route, state }) => ({ id: `${nn}-${slug}`, route, state })), variants }))
}

async function main(): Promise<void> {
  if (args.list) {
    for (const x of SHOTS) console.log(`${x.nn}-${x.slug}\t${x.route}\t${x.state}`)
    return
  }
  mkdirSync(SHOTS_DIR, { recursive: true })
  mkdirSync(AUDIT_DIR, { recursive: true })
  const phases = new Set((args.phases ?? 'shots,keyboard,links,tts').split(','))
  const wanted = args.variants ? args.variants.split(',') : undefined
  const variants = allVariants().filter((v) => !wanted || wanted.includes(v.name))
  const only = args.only ? args.only.split(',') : undefined
  const selected = scenes.filter((sc) => !only || only.some((o) => sc.id.includes(o) || sc.shots.some(([slug]) => slug.includes(o)) || SHOTS.some((x) => x.scene === sc.id && x.nn === o)))
  const browser = await chromium.launch()
  const started = Date.now()
  try {
    if (phases.has('shots')) {
      console.log(`${selected.length} scenes, ${SHOTS.filter((x) => selected.some((sc) => sc.id === x.scene)).length} shots × ${variants.length} variants`)
      await pool(variants, Number(args.jobs ?? 4), async (v) => {
        const t0 = Date.now()
        const r = await runVariant(browser, v, selected, !args['no-axe'])
        console.log(`${v.name}: ${Object.keys(r.shots).length} shots, ${r.errors.length} scene errors, ${r.missing.length} missing, ${Math.round((Date.now() - t0) / 1000)} s`)
      })
      writeIndex()
    }
    if (phases.has('keyboard')) {
      const out = await keyboardAudit(browser)
      writeFileSync(join(AUDIT_DIR, 'keyboard.json'), JSON.stringify(out, null, 1))
      console.log('keyboard audit written')
    }
    if (phases.has('tts')) {
      const out = await ttsAudit(browser, join(SHOTS_DIR, 'tts'))
      writeFileSync(join(AUDIT_DIR, 'tts.json'), JSON.stringify(out, null, 1))
      console.log('tts audit written')
    }
    if (phases.has('links')) {
      const out = await linkAudit(browser, join(SHOTS_DIR, 'index.json'), { depth: Number(args['crawl-depth'] ?? 2), cap: Number(args['crawl-cap'] ?? 6000), external: !args['no-external'] })
      writeFileSync(join(AUDIT_DIR, 'links.json'), JSON.stringify(out, null, 1))
      console.log(`link audit written: ${out.internal.checked} internal routes, ${out.internal.dead.length} dead`)
    }
  } finally {
    await browser.close()
  }
  console.log(`done in ${Math.round((Date.now() - started) / 1000)} s`)
}

void main().catch((e) => {
  console.error(e)
  process.exit(1)
})
