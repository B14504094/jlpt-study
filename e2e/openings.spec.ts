import { readFile } from 'node:fs/promises'
import en from '../src/i18n/en.json' with { type: 'json' }
import zh from '../src/i18n/zh-Hant.json' with { type: 'json' }
import { signature } from '../src/lib/practiceMix.ts'
import type { Question } from '../src/lib/types.ts'
import { expect, test, type Page } from './test.ts'

// Whichever exercise is opened, it begins with its own questions, and with others than the exercise before. The due cards
// of other lessons come later, and each of them in one lesson's exercise a day.
type Card = { ef: number; iv: number; reps: number; due: number; lapses: number }
type Reader = 'chinese' | 'other'
const today = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000)
const card = (late: number): Card => ({ ef: 2.5, iv: 1, reps: 1, due: today - late, lapses: 0 })
const LANG = { chinese: ['zh-Hant', zh], other: ['en', en] } as const

/** おはよう, こんにちは and こんばんは: the three that every lesson began with. */
const GREETINGS = ['n5-v-0713', 'n5-v-0714', 'n5-v-0715']
const TEN = ['vocab/3', 'vocab/4', 'vocab/5', 'vocab/6', 'grammar/1', 'grammar/2', 'grammar/3', 'kanji/1', 'kanji/2', 'kanji/3']
/** The greetings, then words of later lessons than the ten. */
async function dueCards(n: number): Promise<Record<string, Card>> {
  const words = (JSON.parse(await readFile('src/data/vocab/n5.json', 'utf8')) as { id: string; lesson: number }[]).filter((v) => v.lesson > 8 && !GREETINGS.includes(v.id)).map((v) => v.id)
  return Object.fromEntries([...GREETINGS, ...words].slice(0, n).map((id, i) => [id, card(1 + (i % 9))]))
}
const start = (page: Page, reader: Reader, progress: object = {}, quizzes?: object) =>
  page.addInitScript(
    ([settings, progress, quizzes]) => {
      if (localStorage.getItem('jlpt.settings.v1')) return
      localStorage.setItem('jlpt.settings.v1', settings!)
      localStorage.setItem('jlpt.progress.v1', progress!)
      if (quizzes) localStorage.setItem('jlpt.quizzes.v1', quizzes)
    },
    [
      JSON.stringify({ state: { lang: LANG[reader][0], reader, unlockAll: true }, version: 1 }),
      JSON.stringify({ state: { cards: {}, mistakes: {}, days: {}, checkpoints: {}, unlocked: ['N5'], conj: {}, done: {}, skipped: {}, speed: {}, ...progress }, version: 8 }),
      quizzes && JSON.stringify({ state: quizzes, version: 4 }),
    ] as const,
  )
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('jlpt.progress.v1')!).state) as Promise<{ cards: Record<string, Card>; mistakes: Record<string, unknown> }>

/** Goes to a page inside the app, as a link does (nothing is loaded again). */
const go = (page: Page, route: string) => page.evaluate((r) => { location.hash = `#/${r}` }, route)
/** The questions of the exercise on the screen, in their order. */
async function questions(page: Page): Promise<Question[]> {
  const q = page.getByTestId('question')
  await expect(q).toBeVisible()
  const list = () => page.evaluate(() => JSON.parse(sessionStorage.getItem(`jlpt.resume:${location.hash.slice(1).split('?')[0]}:session`) ?? 'null') as { questions: Question[]; index: number } | null)
  await expect.poll(async () => (await list())?.questions.length).toBeGreaterThan(0)
  const { questions, index } = (await list())!
  await expect(q).toHaveAttribute('data-items', questions[index].itemIds.join(','))
  return questions
}
const open = async (page: Page, route: string) => {
  await go(page, route)
  return questions(page)
}
async function leave(page: Page, words: typeof zh | typeof en) {
  page.once('dialog', (d) => void d.accept())
  await page.getByRole('link', { name: words['practice.quit'] }).click()
  await expect(page.getByTestId('question')).toHaveCount(0)
}
/** Answers `n` questions one after the other (or skips those that take many steps); gives what was on the screen. */
const answer = (page: Page, n = 1) =>
  page.evaluate(async (n) => {
    const at = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
    const until = async (ok: () => unknown) => {
      for (let i = 0; !ok(); i++) {
        if (i > 1000) throw new Error('the exercise does not go on')
        await new Promise((r) => setTimeout(r, 5))
      }
    }
    const seen: { items: string; label?: string }[] = []
    for (let i = 0; i < n; i++) {
      const q = at('question')!
      seen.push({ items: q.dataset.items!, label: at('q-label')?.innerText.trim() })
      ;(['mc', 'order'].includes(q.dataset.kind!) ? at('option-0') : at('skip'))!.click()
      await until(() => at('next'))
      at('next')!.click()
      await until(() => !at('next'))
    }
    return seen
  }, n)

const isDue = (q: Question) => q.label === 'review'
/** The rules for the due cards of an exercise; gives them. */
function rules(qs: readonly Question[], where: string): string[] {
  const at = qs.flatMap((q, i) => (isDue(q) ? [i] : []))
  for (const i of at) {
    expect(i, where).toBeGreaterThanOrEqual(4)
    expect(i, where).toBeLessThan(qs.length - 1)
    expect(at, where).not.toContain(i + 1)
  }
  return at.flatMap((i) => qs[i].itemIds)
}

for (const reader of ['chinese', 'other'] as const)
  for (const n of [0, 1, 3, 10, 300])
    test(`${n} due cards, ten lessons in a row, first only looking, then answering (${reader})`, async ({ page }) => {
      const words = LANG[reader][1]
      const cards = await dueCards(n)
      await start(page, reader, { cards })
      await page.goto('./#/')
      const first: string[] = []
      const early: string[] = []
      for (const lesson of TEN) {
        const qs = await open(page, `practice/N5/${lesson}`)
        await expect(page.getByTestId('q-label').filter({ hasText: words['q.label.review'] })).toHaveCount(0)
        const due = rules(qs, lesson)
        // They were in the plan of the lessons before, but nobody saw them.
        expect(due, lesson).toHaveLength(Math.min(n, 3))
        for (const id of due) expect(cards).toHaveProperty([id])
        first.push(signature(qs[0]))
        early.push(...qs.slice(0, 4).map(signature))
        await leave(page, words)
      }
      expect(new Set(first).size).toBe(10)
      // (Of their own questions a word lesson and a kanji lesson share a few: 時間 is in both. Before, it was 3 for all ten.)
      expect(new Set(early).size).toBeGreaterThanOrEqual(37)

      const shown: string[] = []
      const perLesson: number[] = []
      for (const lesson of TEN) {
        const qs = await open(page, `practice/N5/${lesson}`)
        const due = rules(qs, lesson)
        first.push(signature(qs[0]))
        // To the end where cards are waiting, else a few questions.
        const seen = await answer(page, due.length ? qs.findLastIndex(isDue) + 1 : 2)
        seen.forEach((x, i) => {
          expect(x.items).toBe(qs[i].itemIds.join(','))
          expect(x.label === words['q.label.review'], lesson).toBe(isDue(qs[i]))
        })
        shown.push(...due)
        perLesson.push(due.length)
        await leave(page, words)
      }
      expect(new Set(first).size).toBe(20)
      expect(new Set(shown).size, 'no due card in two lessons').toBe(shown.length)
      expect(perLesson).toEqual(TEN.map((_, i) => Math.max(0, Math.min(3, n - 3 * i))))

      // Nobody lost a card: a right answer moved it, a wrong one is a mistake that is still due, and today's review has it.
      const after = await saved(page)
      for (const id of Object.keys(cards)) {
        expect(after.cards, id).toHaveProperty([id])
        if (!shown.includes(id)) expect(after.cards[id]).toEqual(cards[id])
        else expect(after.cards[id].due > today, id).toBe(!(id in after.mistakes))
      }
    })

test('a due card that was only looked at is not in another lesson, but in the daily review', async ({ page }) => {
  await start(page, 'chinese', { cards: await dueCards(3) })
  await page.goto('./#/')
  const qs = await open(page, 'practice/N5/vocab/3')
  const at = qs.findIndex(isDue)
  await answer(page, at)
  await expect(page.getByTestId('q-label')).toHaveText(zh['q.label.review'])
  const seen = qs[at].itemIds[0]
  await leave(page, zh)
  expect(rules(await open(page, 'practice/N5/vocab/4'), 'vocab/4').sort()).toEqual(GREETINGS.filter((id) => id !== seen))
  await leave(page, zh)
  // The next day it may be in a lesson again.
  await go(page, 'review')
  await page.getByTestId('review-start').click()
  expect((await questions(page)).flatMap((q) => q.itemIds)).toContain(seen)
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('jlpt.opened.v1')!)
    s.state.day--
    localStorage.setItem('jlpt.opened.v1', JSON.stringify(s))
  })
  await page.goto('about:blank')
  await page.goto('./#/practice/N5/vocab/5')
  expect(rules(await questions(page), 'vocab/5')).toHaveLength(3)
})

test('a reload in the middle keeps the questions and their order; practising again begins with others', async ({ page }) => {
  await start(page, 'chinese', { cards: await dueCards(10) })
  await page.goto('./#/practice/N5/vocab/39')
  const qs = await questions(page)
  const at = qs.findIndex(isDue)
  await page.reload()
  expect(await questions(page)).toEqual(qs)
  await answer(page, at)
  await page.reload()
  expect(await questions(page)).toEqual(qs)
  await expect(page.getByTestId('q-label')).toHaveText(zh['q.label.review'])
  await answer(page, qs.length - at)
  await page.getByTestId('session-summary').getByRole('button', { name: zh['practice.summary.again'] }).click()
  const again = await questions(page)
  expect(signature(again[0])).not.toBe(signature(qs[0]))
  const before = rules(qs, 'first')
  for (const id of rules(again, 'again')) expect(before).not.toContain(id)
})

test('the same lesson ten times, and from one lesson straight to the next: another first question', async ({ page }) => {
  await start(page, 'other', { cards: await dueCards(3) })
  await page.goto('./#/')
  const first: string[] = []
  for (let i = 0; i < 10; i++) {
    first.push(signature((await open(page, 'practice/N5/vocab/5'))[0]))
    await leave(page, en)
  }
  expect(new Set(first).size).toBe(10)
  // (No page between them: nothing of the lesson before may stay.)
  for (const lesson of ['vocab/6', 'vocab/7', 'grammar/4', 'vocab/6']) {
    const qs = await open(page, `practice/N5/${lesson}`)
    first.push(signature(qs[0]))
    const [kind, n] = lesson.split('/')
    const file = JSON.parse(await readFile(`src/data/${kind}/n5.json`, 'utf8'))
    const all = (Array.isArray(file) ? file : file.points) as { id: string; lesson: number }[]
    const lessons = new Map(all.map((x) => [x.id, x.lesson]))
    for (const q of qs.slice(0, 4)) for (const id of q.itemIds) expect(lessons.get(id) ?? Number(n), id).toBe(Number(n))
  }
  expect(new Set(first).size).toBe(14)
})

test('reviews of the path, topics and verb forms do not begin with the same due cards or mistakes', async ({ page }) => {
  const cards = await dueCards(3)
  await start(page, 'chinese', { cards, mistakes: { 'n5-v-0100': { n: 1, at: 1 } }, unlocked: ['N5', 'N4'] })
  await page.goto('./#/')
  const first: string[] = []
  for (const n of [1, 2, 3, 4, 5]) {
    await go(page, `level/N4/review/${n}`)
    await page.getByTestId('quiz-begin').click()
    const qs = await questions(page)
    expect(qs[0].label, `review ${n}`).toBeUndefined()
    expect(qs.some((q) => q.label === 'N5')).toBe(true)
    first.push(signature(qs[0]))
    if (n === 5) {
      // A reload in the middle: the same questions in the same order.
      await answer(page, 2)
      await page.reload()
      const begin = page.getByTestId('quiz-begin')
      await begin.or(page.getByTestId('question')).first().waitFor()
      if (await begin.isVisible()) await begin.click()
      expect(await questions(page)).toEqual(qs)
    }
    await go(page, '')
    await expect(page.getByTestId('question')).toHaveCount(0)
  }
  for (const route of ['topic/particles/drill/N5', 'topic/numbers/drill/N5', 'topic/particles/drill/N5', 'level/N5/conjugation/masu/drill', 'level/N5/conjugation/te/drill', 'level/N5/conjugation/masu/drill', 'mistakes/practice']) {
    first.push(signature((await open(page, route))[0]))
  }
  expect(new Set(first).size).toBe(first.length)
})

test('new quizzes with the same mistakes begin with a question of their other lessons', async ({ page }) => {
  const mistakes = Object.fromEntries(GREETINGS.map((id) => [id, { n: 1, at: 1 }]))
  const config = (lesson: number, order: string) => ({ sources: ['mistakes', 'due', `vocab:N5:${lesson}`], types: ['meaning', 'listening', 'wordListen', 'typedReading'], count: 8, order, mode: 'practice' })
  const presets = [3, 4, 5, 6].map((lesson, i) => ({ id: `p${i}`, name: `Quiz ${i}`, config: config(lesson, i % 2 ? 'mixed' : 'grouped'), at: 10 - i }))
  await start(page, 'other', { cards: await dueCards(3), mistakes }, { presets, recent: [] })
  await page.goto('./#/')
  const first: string[] = []
  for (let i = 0; i < 4; i++) {
    await go(page, 'quiz')
    await page.getByTestId('preset-start').nth(i).click()
    const q = page.getByTestId('question')
    await expect(q).toBeVisible()
    const items = (await q.getAttribute('data-items'))!
    expect(GREETINGS).not.toContain(items)
    first.push(items)
    await go(page, '')
    await expect(q).toHaveCount(0)
  }
  expect(new Set(first).size).toBe(4)
})
