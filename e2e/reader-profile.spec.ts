import { expect, test, type Page } from '@playwright/test'
import { unfold } from './builder.ts'
import { openStages } from './path.ts'
import { answerHandsOn } from './handsOn.ts'
import en from '../src/i18n/en.json' with { type: 'json' }
import zh from '../src/i18n/zh-Hant.json' with { type: 'json' }
import kanjiN1 from '../src/data/kanji/n1.json' with { type: 'json' }
import kanjiN4 from '../src/data/kanji/n4.json' with { type: 'json' }
import kanjiN5 from '../src/data/kanji/n5.json' with { type: 'json' }
import vocabN5 from '../src/data/vocab/n5.json' with { type: 'json' }

// The two learner profiles (src/lib/readerPath.ts): asked on the first visit, switched in Settings, and switching
// keeps every bit of progress.

const settingsOf = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('jlpt.settings.v1')!).state)
const progressOf = (page: Page) => page.evaluate(() => localStorage.getItem('jlpt.progress.v1'))

test('the first visit asks two short questions, one at a time: the language, then whether the learner reads Chinese', async ({ page }) => {
  await page.goto('./')
  const picker = page.getByRole('dialog')
  // One question on the screen, nothing chosen for the learner, and nothing saved yet.
  await expect(picker).toHaveAttribute('data-step', 'language')
  await expect(picker.locator('.first-choice')).toHaveCount(2)
  await expect(picker.getByText(zh['reader.question'])).toHaveCount(0)
  // Choosing English changes the language of the second question at once; back leads to the first.
  await page.getByTestId('lang-en').click()
  await expect(picker.getByRole('heading', { name: en['reader.question'] })).toBeFocused()
  await expect(picker.locator('.first-choice')).toHaveCount(2)
  await page.getByTestId('first-back').click()
  await expect(picker).toHaveAttribute('data-step', 'language')
  await page.getByTestId('lang-zh-Hant').click()
  await expect(picker.getByRole('heading', { name: zh['reader.question'] })).toBeVisible()
  // A reload in the middle starts over.
  await page.reload()
  await expect(picker).toHaveAttribute('data-step', 'language')
  await page.getByTestId('lang-en').click()
  await page.getByTestId('reader-chinese').click()
  await expect(picker).toBeHidden()
  await expect(page.locator('main h1')).toBeAttached()
  // The profile is its own setting: English explanations, and a reader of Chinese.
  const saved = await settingsOf(page)
  expect(saved.lang).toBe('en')
  expect(saved.reader).toBe('chinese')
  await page.reload()
  await expect(page.locator('main h1')).toBeAttached()
  await expect(picker).toHaveCount(0)
})

test('the first visit by keyboard alone', async ({ page }) => {
  await page.goto('./')
  const picker = page.getByRole('dialog')
  await expect(picker.getByRole('heading')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByTestId('lang-zh-Hant')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(picker.getByRole('heading', { name: zh['reader.question'] })).toBeFocused()
  // Nothing behind the question can be reached, and Escape does not skip it.
  await page.keyboard.press('Escape')
  await expect(picker).toBeVisible()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(page.getByTestId('reader-other')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(picker).toBeHidden()
  expect((await settingsOf(page)).reader).toBe('other')
})

test('switching profile changes the kanji steps and lessons, and keeps all progress', { tag: '@live' }, async ({ page }) => {
  // A learner who does not read Chinese, with the first kanji lesson learned and one step done.
  const lesson1 = kanjiN5.kanji.filter((k) => k.lesson === 1).map((k) => k.id)
  const cards = Object.fromEntries(lesson1.map((id) => [id, { ef: 2.5, iv: 1, reps: 1, due: 0, lapses: 0 }]))
  await page.addInitScript(
    ({ cards }) => {
      if (localStorage.getItem('jlpt.settings.v1')) return
      localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant' }, version: 1 }))
      localStorage.setItem('jlpt.progress.v1', JSON.stringify({ state: { cards, done: { kana: { at: 1 } } }, version: 5 }))
    },
    { cards },
  )
  await page.goto('./#/path/N5')
  const steps = page.getByTestId('path-steps')
  const other = Number(await steps.getAttribute('data-other'))
  const chinese = Number(await steps.getAttribute('data-chinese'))
  expect(chinese).toBeLessThan(other)
  await expect(page.getByTestId('path')).toContainText(`/${other} 步`)
  await expect(steps).toHaveText(zh['path.profileSteps'].replace('{n}', String(other)).replace('{c}', String(chinese)).replace('{o}', String(other)))
  await openStages(page)
  // Every kanji lesson is a step of its own, and the Mandarin → on'yomi aid is not on this path.
  await expect(page.getByTestId('step-kanji:1')).toHaveAttribute('data-complete', 'true')
  await expect(page.getByTestId('step-topic:onyomi')).toHaveCount(0)
  const before = await progressOf(page)

  // Settings: "I read Chinese characters".
  await page.goto('./#/settings')
  const toggle = page.getByRole('switch', { name: zh['settings.reader'] })
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  expect((await settingsOf(page)).reader).toBe('chinese')

  // The path: steps only for the kanji that differ from Chinese, and the aid before the first of them.
  await page.goto('./#/path/N5')
  await expect(page.getByTestId('path')).toContainText(`/${chinese} 步`)
  await openStages(page)
  await expect(page.getByTestId('step-kanji:1')).toHaveCount(0)
  const merged = page.getByTestId('step-kanji:1-8')
  await expect(merged).toContainText('和中文不同的漢字（1）')
  // Lesson 1 learned is not all eight lessons.
  await expect(merged).toHaveAttribute('data-complete', 'false')
  await expect(page.getByTestId('step-topic:onyomi')).toBeVisible()
  expect(await progressOf(page)).toBe(before)

  // The step: only the kanji that differ, with every label that applies.
  await merged.click()
  await expect(page).toHaveURL(/#\/level\/N5\/kanji\/1\?to=8$/)
  await expect(page.getByTestId('reader-about')).toBeVisible()
  const inStep = kanjiN5.kanji.filter((k) => k.lesson <= 8)
  await expect(page.locator('[data-testid^="kanji-n5-k-"]')).toHaveCount(inStep.filter((k) => k.tags.length > 0).length)
  const yen = page.getByTestId(`kanji-${inStep.find((k) => k.char === '円')!.id}`)
  await expect(yen.getByTestId('kanji-tag')).toHaveText(['字形不同'])
  await expect(yen.getByTestId('kanji-form')).toContainText('圓')

  // A kanji that is the same as in Chinese is in the vocabulary lesson that uses it first: readings and a word.
  const word = vocabN5.find((v) => v.word === '山')!
  await page.goto(`./#/level/N5/vocab/${word.lesson}`)
  const mountain = page.getByTestId(`lesson-kanji-${kanjiN5.kanji.find((k) => k.char === '山')!.id}`)
  await expect(mountain).toContainText('サン')
  await expect(mountain.getByTestId('lesson-kanji-word')).toContainText('山')
  // Its own page has no meaning or stroke order.
  await mountain.click()
  await expect(page.getByTestId('kanji-detail')).toHaveAttribute('data-reader', 'chinese')
  await expect(page.getByTestId('kanji-known')).toBeVisible()
  await expect(page.getByTestId('kanji-detail').getByTestId('stroke-order')).toHaveCount(0)

  // Back to the full profile: every lesson a step again, nothing lost.
  await page.goto('./#/settings')
  await page.getByRole('switch', { name: zh['settings.reader'] }).click()
  await page.goto('./#/path/N5')
  await expect(page.getByTestId('path')).toContainText(`/${other} 步`)
  await openStages(page)
  await expect(page.getByTestId('step-kanji:1')).toHaveAttribute('data-complete', 'true')
  await expect(page.getByTestId('step-kana')).toHaveAttribute('data-complete', 'true')
  expect(await progressOf(page)).toBe(before)
  // The vocabulary lesson is words only, as before.
  await page.goto(`./#/level/N5/vocab/${word.lesson}`)
  await expect(page.getByTestId('practice').first()).toBeVisible()
  await expect(page.getByTestId('lesson-kanji')).toHaveCount(0)
})

test('a reader of Chinese is asked for readings in a vocabulary lesson, with at most one single kanji to type', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('jlpt.settings.v1'))
      localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader: 'chinese' }, version: 1 }))
  })
  await page.goto(`./#/practice/N5/vocab/${vocabN5.find((v) => v.word === '山')!.lesson}`)
  const question = page.getByTestId('question')
  await expect(question).toBeVisible()
  // Walk the whole session: words to read, and at most one 「輸入這個漢字的一個讀音」 (a wrong one comes back once).
  let readings = 0
  const kanji = new Set<string>()
  for (let i = 0; i < 40 && (await question.count()); i++) {
    if (await question.getByText(zh['q.kanjiType']).isVisible()) kanji.add((await question.innerText()).replace(/\s+/g, ''))
    if (await question.getByText(zh['q.kanjiRead']).or(question.getByText(zh['q.type'])).first().isVisible()) readings++
    const kind = await question.getAttribute('data-kind')
    if ((await answerHandsOn(page, kind)) !== undefined) continue
    if (kind === 'flash') {
      await page.getByTestId('flash-flip').click()
      await page.getByTestId('grade-4').click()
      continue
    }
    if (kind === 'type') {
      await page.getByTestId('reading-input').fill('a')
      await page.getByTestId('reading-input').press('Enter')
    } else if (kind === 'mc' || kind === 'spot') await page.getByTestId('option-0').click()
    // (The matching game ends a lesson.)
    else if (kind === 'match') break
    else throw new Error(`a kind this test cannot answer: ${kind}`)
    await expect(page.getByTestId('feedback')).toBeVisible()
    await page.getByTestId('next').click()
    await expect(page.getByTestId('feedback')).toHaveCount(0)
  }
  expect(readings).toBeGreaterThan(0)
  expect(kanji.size).toBeLessThanOrEqual(1)
})

const asReader = (page: Page, reader: 'chinese' | 'other') =>
  page.addInitScript((r) => localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader: r }, version: 1 })), reader)

test('a kanji with another meaning says so, and a word that misleads carries its own badge', async ({ page }) => {
  await asReader(page, 'chinese')
  const run = kanjiN4.kanji.find((k) => k.char === '走')!
  await page.goto(`./#/level/N4/kanji/${run.lesson}?to=${run.lesson}`)
  const card = page.getByTestId(`kanji-${run.id}`)
  await expect(card.getByTestId('kanji-tag')).toHaveText([zh['kanji.tag.meaningDiffers']])
  await expect(card.getByTestId('words-to-watch')).toContainText('跑')
  // 手紙: its kanji are as in Chinese, the word is a false friend.
  const letter = vocabN5.find((v) => v.word === '手紙')!
  await page.goto(`./#/level/N5/vocab/${letter.lesson}`)
  await expect(page.locator(`[id="${letter.id}"]`).getByText(zh['kanji.tag.meaningDiffers'])).toBeVisible()
})

test('the kanji list finds a kanji under each way it differs from Chinese', async ({ page }) => {
  await asReader(page, 'chinese')
  await page.goto('./#/list/kanji?level=N4')
  await unfold(page, 'list-filters')
  const sheet = page.getByTestId('list-sheet')
  const count = (tag: string) => kanjiN4.kanji.filter((k) => (k.tags as string[]).includes(tag)).length
  for (const [value, n, has, not] of [
    ['form', count('formDiffers'), '図', '町'],
    ['meaning', count('meaningDiffers'), '走', '図'],
    ['differs', kanjiN4.kanji.filter((k) => k.tags.length > 0).length, '走', '茶'],
    ['same', kanjiN4.kanji.filter((k) => k.tags.length === 0).length, '茶', '町'],
  ] as const) {
    await page.getByTestId('list-group').selectOption(value)
    await expect(page.getByTestId('list-count')).toContainText(String(n))
    await expect(sheet).toContainText(has)
    await expect(sheet).not.toContainText(not)
  }
})

test('the kanji no word uses: optional after the N1 path, and off the path of readers of Chinese', { tag: '@live' }, async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'zh-Hant', reader: 'other', unlockAll: true }, version: 1 }))
  })
  await page.goto('./#/path/N1')
  const other = page.getByTestId('other-kanji')
  await expect(other).toContainText(zh['path.other'])
  await expect(other).toContainText(String(kanjiN1.kanji.filter((k) => 'extra' in k).length))
  // Folded, after the last stage, and no step of the path.
  await expect(page.getByTestId('other-kanji-1')).toHaveCount(0)
  await expect(page.locator('[data-testid="stage-exam"] ~ *')).toHaveCount(0)
  await openStages(page)
  await expect(page.getByTestId('step-kanji:75')).toHaveCount(1)
  await expect(page.getByTestId('step-kanji:76')).toHaveCount(0)
  await page.getByTestId('other-kanji-toggle').click()
  await page.getByTestId('other-kanji-1').click()
  await expect(page).toHaveURL(/#\/level\/N1\/kanji\/76$/)
  await expect(page.getByTestId('other-about')).toBeVisible()
  await expect(page.getByTestId('practice').first()).toBeVisible()

  await page.goto('./#/settings')
  await page.getByRole('switch', { name: zh['settings.reader'] }).click()
  await page.goto('./#/path/N1')
  await expect(page.getByTestId('path-steps')).toBeAttached()
  await expect(page.getByTestId('other-kanji')).toHaveCount(0)
  // Still there to look up: the level's kanji page, without practice.
  await page.goto('./#/level/N1?tab=kanji')
  await expect(page.getByTestId('other-kanji')).toBeVisible()
  await page.goto('./#/level/N1/kanji/76')
  await expect(page.getByTestId('other-about')).toBeVisible()
  await expect(page.getByTestId('practice')).toHaveCount(0)
})
