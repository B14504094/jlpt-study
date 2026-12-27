import { readFileSync } from 'node:fs'
import { expect, noRecordings, test, type Page } from './test.ts'
import type { Drill, DrillKind } from '../src/data/schema.ts'
import en from '../src/i18n/en.json' with { type: 'json' }
import zh from '../src/i18n/zh-Hant.json' with { type: 'json' }
import { stripFurigana } from '../src/lib/furigana.ts'
import { answerByTouch, tap } from './taps.ts'

// The written questions of the lessons (中文式日文, 相似文法, 搭配, 用法, 同字不同音, 生活日語) on an iPhone with Safari's bars,
// with taps on the screen and key presses only.
test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true })

const LEVELS = ['n5', 'n4', 'n3', 'n2', 'n1'] as const
const all = LEVELS.flatMap((l) => (JSON.parse(readFileSync(new URL(`../src/data/drills/${l}.json`, import.meta.url), 'utf8')) as Drill[]).map((d) => ({ ...d, level: l.toUpperCase() })))
/** Kinds that are published, each with the lesson that has most of them. */
const KINDS = (['mistake', 'similar', 'partner', 'usage', 'sameKanji', 'life'] as DrillKind[]).flatMap((kind) => {
  const n = new Map<string, number>()
  for (const d of all) if (d.kind === kind) n.set(`${d.step.split(':')[0]}:${d.level}:${d.step.split(':')[1]}`, (n.get(`${d.step.split(':')[0]}:${d.level}:${d.step.split(':')[1]}`) ?? 0) + 1)
  const best = [...n].sort((a, b) => b[1] - a[1])[0]
  return best ? [{ kind, src: best[0], n: Math.min(3, best[1]) }] : []
})

async function start(page: Page, state: object = {}, voice = false) {
  await noRecordings(page)
  await page.addInitScript(
    ([state, voice]) => {
      if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader: 'chinese', unlockAll: true, ...(state as object) }, version: 1 }))
      const v = { lang: 'ja-JP', localService: true, name: 'Test voice', voiceURI: 'test', default: true }
      // (A real utterance takes no made-up voice.)
      const w = window as unknown as { said: string[]; SpeechSynthesisUtterance: unknown }
      const said: string[] = (w.said = [])
      if (voice)
        w.SpeechSynthesisUtterance = class {
          constructor(public text: string) {}
          addEventListener() {}
        }
      const s = window.speechSynthesis
      Object.defineProperty(s, 'getVoices', { value: () => (voice ? [v] : []) })
      Object.defineProperty(s, 'cancel', { value: () => {} })
      Object.defineProperty(s, 'speak', { value: (u: SpeechSynthesisUtterance) => said.push(u.text) })
    },
    [state, voice] as const,
  )
}
const link = (src: string, kind: string, n: number, seed = 7) => `./#/quiz/take/${seed}?src=${src}&types=${kind}&n=${n}&order=mixed&mode=practice&seed=${seed}`

/** Which written question is on the screen, by its item and its texts. */
async function shown(page: Page, kind: DrillKind) {
  const q = page.getByTestId('question')
  await expect(q).toHaveAttribute('data-type', kind)
  const items = (await q.getAttribute('data-items'))!
  const text = (await q.innerText()).replace(/\s/g, '')
  const mine = all.filter((d) => d.kind === kind && d.items[0] === items)
  return { text, mine }
}

for (const { kind, src, n } of KINDS)
  test(`${kind}: answered by touch, with the reason, and then with keys`, async ({ page }) => {
    await start(page, {}, true)
    await page.goto(link(src, kind, n))
    await tap(page, page.getByTestId('quiz-begin'))
    for (let i = 0; i < n; i++) {
      const { mine } = await shown(page, kind)
      expect(mine.length).toBeGreaterThan(0)
      // Everything is on the screen without scrolling sideways.
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
      const options = page.locator('[data-testid^="option-"]')
      expect(await options.count()).toBeGreaterThanOrEqual(3)
      if (i % 2 === 0) await tap(page, options.nth(i % (await options.count())))
      else await page.keyboard.press('2')
      const feedback = page.getByTestId('feedback')
      await expect(feedback).toBeVisible()
      // The reason stands there without opening anything.
      const why = mine.map((d) => stripFurigana(d.why.zhHant).replace(/\s/g, ''))
      const read = await feedback.evaluate((el) => {
        const c = el.cloneNode(true) as HTMLElement
        for (const rt of c.querySelectorAll('rt, rp')) rt.remove()
        return (c.textContent ?? '').replace(/\s/g, '')
      })
      expect(why.some((w) => read.includes(w)), `${read} has none of ${why.join(' / ')}`).toBe(true)
      if (i % 2 === 0) await tap(page, page.getByTestId('next'))
      else await page.keyboard.press('Enter')
    }
    await expect(page.getByTestId('quiz-results')).toBeVisible()
  })

const step = KINDS[0]!.src.split(':')
test('a lesson practice has some of them, counts them for the word or point, and a wrong one goes to Mistakes', async ({ page }) => {
  await start(page)
  await page.goto(`./#/level/${step[1]}/${step[0]}/${step[2]}`)
  await tap(page, page.getByTestId('practice'))
  const written: string[] = []
  await expect(page.getByTestId('question')).toBeVisible()
  for (;;) {
    const q = page.getByTestId('question')
    if (await q.isVisible()) {
      const type = (await q.getAttribute('data-type'))!
      if (KINDS.some((k) => k.kind === type)) written.push(type)
    }
    if (!(await answerByTouch(page, written.length))) break
  }
  expect(written.length).toBeGreaterThanOrEqual(3)
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('jlpt.progress.v1')!).state)
  for (const id of [...Object.keys(saved.cards), ...Object.keys(saved.mistakes)]) expect(id).not.toContain('-d-')
})

test('each kind has its switch, and a kind that is off is not asked', async ({ page }) => {
  await start(page, { offTypes: KINDS.map((k) => k.kind) })
  await page.goto(`./#/level/${step[1]}/${step[0]}/${step[2]}`)
  await tap(page, page.getByTestId('practice'))
  await expect(page.getByTestId('question')).toBeVisible()
  let n = 0
  for (;;) {
    const q = page.getByTestId('question')
    if (await q.isVisible()) expect(KINDS.map((k) => k.kind)).not.toContain(await q.getAttribute('data-type'))
    if (!(await answerByTouch(page, n++))) break
  }
  await page.goto('./#/settings')
  await tap(page, page.getByTestId('type-switches').locator('summary'))
  for (const kind of ['mistake', 'similar', 'partner', 'usage', 'sameKanji', 'life'] as const) {
    const on = page.getByRole('checkbox', { name: zh[`quiz.type.${kind}`], exact: true }).or(page.getByRole('switch', { name: zh[`quiz.type.${kind}`], exact: true }))
    await expect(on).toHaveCount(1)
  }
})

const heard = all.find((d) => d.mode === 'hear')
test('what is heard is spoken, and not shown before the answer', async ({ page }) => {
  test.skip(!heard)
  const src = `${heard!.step.split(':')[0]}:${heard!.level}:${heard!.step.split(':')[1]}`
  const lines = all.filter((d) => d.mode === 'hear' && d.level === heard!.level && d.step === heard!.step).map((d) => stripFurigana(d.ja!))
  await start(page, { lang: 'en' }, true)
  await page.goto(link(src, 'life', 10))
  await tap(page, page.getByTestId('quiz-begin'))
  let seen = 0
  for (;;) {
    await expect(page.getByTestId('question').or(page.getByTestId('quiz-results'))).toBeVisible()
    if (await page.getByTestId('quiz-results').isVisible()) break
    const q = page.getByTestId('question')
    const hears = await q.getByText(en['q.lifeHear']).count()
    if (hears) {
      seen++
      await expect.poll(() => page.evaluate(() => (window as unknown as { said: string[] }).said.at(-1) ?? '')).not.toBe('')
      const said = await page.evaluate(() => (window as unknown as { said: string[] }).said.at(-1)!)
      expect(lines).toContain(said)
      expect(await q.evaluate((el) => (el.textContent ?? '').replace(/\s/g, ''))).not.toContain(said)
    }
    await answerByTouch(page, seen)
  }
  expect(seen).toBeGreaterThan(0)
})
