import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from './test.ts'

// The level below comes back: in the reviews of the path, and in the checkpoint.
type Card = { ef: number; iv: number; reps: number; due: number; lapses: number }
type Item = { id: string; lesson: number }
const today = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000)
const card = (late: number, iv = 6, reps = 2): Card => ({ ef: 2.5, iv, reps, due: today - late, lapses: 0 })
const items = async (kind: 'vocab' | 'grammar' | 'kanji', level: string): Promise<Item[]> => {
  const f = JSON.parse(await readFile(`src/data/${kind}/${level}.json`, 'utf8'))
  return Array.isArray(f) ? f : (f.points ?? f.kanji)
}
const start = (page: Page, progress: object = {}, settings: object = {}) =>
  page.addInitScript(
    ([settings, progress]) => {
      if (localStorage.getItem('jlpt.settings.v1')) return
      localStorage.setItem('jlpt.settings.v1', settings)
      localStorage.setItem('jlpt.progress.v1', progress)
    },
    [
      JSON.stringify({ state: { lang: 'zh-Hant', reader: 'chinese', unlockAll: true, ...settings }, version: 1 }),
      JSON.stringify({ state: { cards: {}, mistakes: {}, days: {}, checkpoints: {}, unlocked: ['N5'], conj: {}, done: {}, skipped: {}, speed: {}, ...progress }, version: 8 }),
    ] as const,
  )
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('jlpt.progress.v1')!).state) as Promise<{ cards: Record<string, Card>; mistakes: Record<string, object>; done: Record<string, unknown> }>
type Q = { qid: string; kind: string; label?: string; itemIds: string[]; answer?: number }
/** The questions of the running review, as the tab keeps them for a reload. */
const running = (page: Page) =>
  page.evaluate(() => {
    const key = Object.keys(sessionStorage).find((k) => k.startsWith('jlpt.resume:') && k.endsWith(':session'))
    return key ? (JSON.parse(sessionStorage.getItem(key)!) as { questions: Q[]; index: number }) : undefined
  }) as Promise<{ questions: Q[]; index: number } | undefined>
async function open(page: Page, level: string, n: number, seed = '') {
  await page.goto(`./#/level/${level}/review/${n}${seed && `/${seed}`}`)
  await page.getByTestId('quiz-begin').click()
  await expect(page.getByTestId('question')).toBeVisible()
  await expect.poll(async () => !!(await running(page))).toBe(true)
  return (await running(page))!.questions
}
const skip = async (page: Page) => {
  await page.getByTestId('skip').click()
  await page.getByTestId('next').click()
}
const label = (page: Page) => page.getByTestId('q-label')

for (const [level, below, reader, lang, size, theme] of [
  ['N4', 'N5', 'chinese', 'zh-Hant', [360, 640], 'light'],
  ['N3', 'N4', 'other', 'en', [360, 640], 'dark'],
  ['N4', 'N5', 'other', 'en', [1452, 900], 'light'],
  ['N1', 'N2', 'chinese', 'zh-Hant', [1452, 900], 'dark'],
] as const)
  test(`placed into ${level} without a history: a quarter of a review is common words and grammar of ${below} (${reader}, ${size[0]})`, async ({ page }) => {
    await page.setViewportSize({ width: size[0], height: size[1] })
    await start(page, {}, { reader, lang, theme })
    const questions = await open(page, level, 2)
    const back = questions.filter((q) => q.label === below)
    expect(back.length).toBe(Math.round(questions.length / 4))
    for (const q of back) for (const id of q.itemIds) expect(id).toMatch(new RegExp(`^${below.toLowerCase()}-[vg]-`))
    const common = [...(await items('vocab', below.toLowerCase())), ...(await items('grammar', below.toLowerCase()))]
    for (const q of back) expect(common.find((x) => x.id === q.itemIds[0].split('#')[0])!.lesson).toBeLessThanOrEqual(10)
    // The small label is there on these questions, and on no other.
    for (const q of questions) {
      await expect(page.getByTestId('question')).toHaveAttribute('data-items', q.itemIds.join(','))
      if (q.label) await expect(label(page)).toHaveText(below)
      else await expect(label(page)).toHaveCount(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
      await skip(page)
    }
    await expect(page.getByTestId('quiz-results')).toBeVisible()
    await expect(page.getByTestId('quiz-results')).toContainText(below)
  })

test('finished N5 and now in N4: the due and wrong cards of N5 come, a wrong answer is kept, and N5 stays finished', async ({ page }) => {
  const [words, points, kanji] = await Promise.all([items('vocab', 'n5'), items('grammar', 'n5'), items('kanji', 'n5')])
  const cards = Object.fromEntries([...words, ...points, ...kanji].map((x) => [x.id, card(-20, 30, 4)]))
  // The first lesson is just finished (four of five words), and those words are due.
  const first = words.filter((w) => w.lesson === 1)
  first.forEach((w, i) => (cards[w.id] = card(i < Math.ceil(first.length * 0.8) ? 5 : 40, 6, i < Math.ceil(first.length * 0.8) ? 2 : 0)))
  const known = first.slice(0, Math.ceil(first.length * 0.8)).map((w) => w.id)
  for (const w of first.slice(known.length)) delete cards[w.id]
  await start(page, { cards, unlocked: ['N5', 'N4'], checkpoints: { N5: { best: 90, passed: true, at: 1 } }, days: { '2026-12-01': 20 } })
  const questions = await open(page, 'N4', 1)
  const back = questions.filter((q) => q.label === 'N5')
  expect(back.length).toBeGreaterThan(2)
  for (const q of back) expect(known).toContain(q.itemIds[0])
  const wrong: string[] = []
  for (const q of questions) {
    if (q.label && q.kind === 'mc') {
      await page.getByTestId(`option-${(q.answer! + 1) % 4}`).or(page.getByTestId(`option-${(q.answer! + 1) % 3}`)).first().click()
      await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'false')
      wrong.push(q.itemIds[0])
      await page.getByTestId('next').click()
    } else if (q.label && q.kind === 'type') {
      await page.getByTestId('reading-input').fill('あああああ')
      await page.getByTestId('type-check').click()
      await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'false')
      wrong.push(q.itemIds[0])
      await page.getByTestId('next').click()
    } else await skip(page)
  }
  await expect(page.getByTestId('quiz-results')).toBeVisible()
  expect(wrong.length).toBeGreaterThan(0)
  const after = await saved(page)
  for (const id of wrong) {
    expect(after.mistakes[id]).toBeDefined()
    expect(after.cards[id]).toMatchObject({ reps: 0 })
  }
  await page.goto('./#/path/N5')
  // A finished stage is closed.
  await expect(page.getByTestId('path')).toBeVisible()
  const closed = page.locator('.stage-head[aria-expanded="false"]')
  while (await closed.count()) await closed.first().click()
  await expect(page.getByTestId('step-vocab:1')).toHaveAttribute('data-complete', 'true')
})

test('N5 has no level below: no label, and its due cards come first', async ({ page }) => {
  const words = await items('vocab', 'n5')
  const path = JSON.parse(await readFile('src/data/path/n5.json', 'utf8')) as { stages: { steps: { kind: string; lesson?: number; n?: number }[] }[] }
  const steps = path.stages.flatMap((s) => s.steps)
  const at = steps.findIndex((s) => s.kind === 'review' && s.n === 5)
  const from = steps.findLastIndex((s, i) => i < at && s.kind === 'review')
  const lessons = steps.slice(from, at).flatMap((s) => (s.kind === 'vocab' ? [s.lesson!] : []))
  const due = lessons.map((n) => words.filter((w) => w.lesson === n).at(-1)!.id)
  await start(page, { cards: Object.fromEntries(due.map((id) => [id, card(9)])) }, { reader: 'other' })
  const questions = await open(page, 'N5', 5)
  expect(questions.filter((q) => q.label)).toEqual([])
  for (const id of due) expect(questions.flatMap((q) => q.itemIds)).toContain(id)
})

test('a reload in the middle goes on with the same questions; so does a review that was begun before this version', async ({ page, context }) => {
  await start(page, { cards: Object.fromEntries((await items('vocab', 'n5')).slice(0, 90).map((w, i) => [w.id, card(i % 9)])) })
  const questions = await open(page, 'N4', 3)
  for (let i = 0; i < 3; i++) await skip(page)
  const url = page.url()
  await page.reload()
  await page.getByTestId('quiz-begin').click()
  await expect(page.getByTestId('question')).toHaveAttribute('data-items', questions[3].itemIds.join(','))
  for (let i = 3; i < questions.length; i++) await skip(page)
  await expect(page.getByTestId('quiz-results')).toContainText('N5')
  expect(url).toContain('/review/3/')

  // Before this version nothing was kept about the choice, and the review had no questions about N5.
  const old = await context.newPage()
  await start(old)
  await old.addInitScript(() => sessionStorage.getItem('seen') ?? sessionStorage.setItem('jlpt.resume:/level/N4/review/3/77:mix', JSON.stringify({ first: [], below: [] })))
  const were = await open(old, 'N4', 3, '77')
  expect(were.filter((q) => q.label)).toEqual([])
  for (let i = 0; i < 2; i++) await skip(old)
  await old.evaluate(() => {
    sessionStorage.setItem('seen', '1')
    for (const k of Object.keys(sessionStorage)) if (k.endsWith(':mix')) sessionStorage.removeItem(k)
  })
  await old.reload()
  await old.getByTestId('quiz-begin').click()
  await expect(old.getByTestId('question')).toHaveAttribute('data-items', were[2].itemIds.join(','))
  for (let i = 2; i < were.length; i++) await skip(old)
  await expect(old.getByTestId('quiz-results')).toBeVisible()
  await expect(old.getByTestId('quiz-results')).not.toContainText('N5')
})

for (const [width, height, lang] of [[360, 640, 'zh-Hant'], [1452, 900, 'en']] as const)
  test(`the checkpoint of N4 has a few questions of N5, with a label, and what is wrong of them is kept (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await start(page, {}, { lang, timer: false })
    await page.goto('./#/checkpoint/N4')
    await page.getByTestId('checkpoint-start').click()
    await expect(page.getByTestId('test')).toBeVisible()
    const questions = await page.evaluate(() => {
      const key = Object.keys(sessionStorage).find((k) => k.endsWith(':run'))!
      return (JSON.parse(sessionStorage.getItem(key)!) as { questions: Q[] }).questions
    })
    const back = questions.filter((q) => q.label)
    expect(back.map((q) => q.label)).toEqual(['N5', 'N5', 'N5', 'N5'])
    for (const [i, q] of questions.entries()) {
      if (q.label) {
        await expect(label(page)).toHaveText('N5')
        await page.getByTestId('option-' + ((q.answer! + 1) % 4)).click()
      } else await expect(label(page)).toHaveCount(0)
      if (i < questions.length - 1) await page.getByTestId('test-next').click()
    }
    page.on('dialog', (d) => void d.accept())
    await page.getByTestId('finish').click()
    const confirm = page.getByTestId('confirm-finish')
    if (await confirm.isVisible().catch(() => false)) await confirm.click()
    await expect(page.getByTestId('checkpoint-result')).toHaveAttribute('data-passed', 'false')
    const { mistakes, cards } = await saved(page)
    for (const q of back) for (const id of q.itemIds) {
      expect(mistakes[id]).toBeDefined()
      expect(cards[id]).toMatchObject({ reps: 0 })
    }
    expect(Object.keys(mistakes).sort()).toEqual([...new Set(back.flatMap((q) => q.itemIds))].sort())
  })
