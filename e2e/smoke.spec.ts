import { expect, test, type Page } from './test.ts'
import { toRomaji } from 'wanakana'
import { answerHandsOn } from './handsOn.ts'
import vocab from '../src/data/vocab/n5.json' with { type: 'json' }
import { VERB_FORMS, conjugate } from '../src/lib/conjugate.ts'
import en from '../src/i18n/en.json' with { type: 'json' }
import zh from '../src/i18n/zh-Hant.json' with { type: 'json' }
import topics from '../src/data/topics.json' with { type: 'json' }

/** Answer whatever question is on screen; returns false once the summary is showing. */
async function answerOne(page: Page): Promise<boolean> {
  const question = page.getByTestId('question')
  const summary = page.getByTestId('session-summary')
  await expect(question.or(summary)).toBeVisible()
  if (await summary.isVisible()) return false

  const kind = await question.getAttribute('data-kind')
  if (kind === 'mc' || kind === 'order' || kind === 'spot') {
    await page.getByTestId('option-0').click()
    await expect(page.getByTestId('feedback')).toBeVisible()
    await page.getByTestId('next').click()
  } else if (kind === 'type') {
    await page.getByTestId('reading-input').fill('taberu')
    await page.getByTestId('reading-input').press('Enter')
    await expect(page.getByTestId('feedback')).toBeVisible()
    await page.getByTestId('next').click()
  } else if (kind === 'build') {
    const n = await page.locator('[data-testid^="tile-"]').count()
    for (let k = 0; k < n; k++) await page.getByTestId(`tile-${k}`).click()
    await page.getByTestId('build-check').click()
    await expect(page.getByTestId('feedback')).toBeVisible()
    await page.getByTestId('next').click()
  } else if (kind === 'flash') {
    await page.getByTestId('flash-flip').click()
    await page.getByTestId('grade-4').click()
  } else if (kind === 'match') {
    const lefts = page.locator('[data-testid^="match-left-"]')
    const ids = await lefts.evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')!.replace('match-left-', '')))
    // The check of a found pair stands in the corner of the tile: the words stay where they are.
    const places = () => lefts.locator('> :first-child').evaluateAll((els) => els.map((e) => [(e as HTMLElement).offsetLeft, (e as HTMLElement).offsetWidth].join()))
    const before = await places()
    for (const id of ids) {
      await page.getByTestId(`match-left-${id}`).click()
      await page.getByTestId(`match-right-${id}`).click()
    }
    expect(await places()).toEqual(before)
    await page.getByTestId('next').click()
  } else if ((await answerHandsOn(page, kind)) === undefined) {
    throw new Error(`unknown question kind: ${kind}`)
  }
  return true
}

test('a learner can pick a language, study a lesson and practise on a phone', { tag: '@live' }, async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })

  // First visit, two short questions: the language (asked in Chinese on a zh-TW browser), then who can read Chinese.
  await page.goto('./')
  const picker = page.getByRole('dialog')
  await expect(picker.getByRole('heading', { name: zh['welcome.title'] })).toBeVisible()
  await expect(picker.getByText(zh['reader.question'])).toHaveCount(0)
  await picker.getByRole('button', { name: /繁體中文/ }).click()
  await expect(picker.getByRole('heading', { name: zh['reader.question'] })).toBeVisible()
  await picker.getByTestId('reader-chinese').click()
  await expect(picker).toBeHidden()

  // Home dashboard in Chinese; the header toggle switches to English at once, and back.
  await expect(page.getByRole('navigation', { name: zh['home.levels'], exact: true })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant')
  await page.getByTestId('lang-toggle').click()
  await expect(page.getByRole('navigation', { name: en['home.levels'], exact: true })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await page.getByTestId('lang-toggle').click()
  await expect(page.getByRole('navigation', { name: zh['home.levels'], exact: true })).toBeVisible()

  // The choice survives a reload.
  await page.reload()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: zh['home.levels'], exact: true })).toBeVisible()

  // N5 → vocabulary lesson 1: twenty words, Japanese marked up as Japanese with furigana.
  await page.getByTestId('level-N5').click()
  await page.getByTestId('lesson-1').click()
  await expect(page.locator('[id^="n5-v-"]')).toHaveCount(20)
  await expect(page.locator('[id^="n5-v-"] [lang="ja"]').first()).toBeVisible()
  expect(await page.locator('[id^="n5-v-"] ruby rt').count()).toBeGreaterThan(0)
  // Chinese meanings carry lang="zh-Hant".
  await expect(page.locator('[id^="n5-v-"] [lang="zh-Hant"]').first()).toBeVisible()

  // Nothing overflows sideways on a phone.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)

  // Practise the lesson to the end: 10–15 questions of mixed types.
  await page.getByTestId('practice').first().click()
  const kinds = new Set<string>()
  let answered = 0
  for (; answered < 20; answered++) {
    const kind = await page
      .getByTestId('question')
      .getAttribute('data-kind', { timeout: 2000 })
      .catch(() => null)
    if (kind) kinds.add(kind)
    if (!(await answerOne(page))) break
  }
  expect(answered).toBeGreaterThanOrEqual(10)
  expect(answered).toBeLessThanOrEqual(15)
  expect(kinds.size).toBeGreaterThanOrEqual(3)
  await expect(page.getByTestId('session-summary')).toBeVisible()

  // Back home, the answers are counted: a one-day streak and words learned.
  await page.getByRole('link', { name: zh['practice.summary.done'], exact: true }).click()
  await page.getByRole('link', { name: zh['nav.home'] }).first().click()
  await expect(page.getByTestId('stat-streak')).toContainText('1')
  await expect(page.getByTestId('stat-words')).toHaveText(/[1-9]/)

  // Search by romaji finds the word.
  await page.getByRole('link', { name: zh['nav.search'] }).first().click()
  await page.getByTestId('search-input').fill('taberu')
  await expect(page.getByTestId('search-results').getByText('食', { exact: false }).first()).toBeVisible()

  // A grammar lesson opens and its practice starts.
  await page.goto('./#/level/N5/grammar/1')
  await page.getByRole('link', { name: /です/ }).first().click()
  await expect(page.getByTestId('grammar-page')).toBeVisible()
  await page.getByTestId('practice').click()
  await expect(page.getByTestId('question')).toBeVisible()

  // The checkpoint starts and shows its first question.
  await page.goto('./#/checkpoint/N5')
  await page.getByTestId('checkpoint-start').click()
  await expect(page.getByTestId('test').getByTestId('question')).toBeVisible()

  expect(errors).toEqual([])
})

test('typing a reading in romaji converts to kana and is accepted', { tag: '@live' }, async ({ page }) => {
  // A returning learner: the language is already chosen, and only meaning and reading questions are on, so a
  // reading question is sure to come (never more than two of a kind in a row).
  await page.addInitScript(() => {
    const offTypes = ['listen', 'flash', 'match', 'dictation', 'odd', 'synonym', 'minimalPair', 'typedCloze']
    localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en', offTypes }, version: 1 }))
  })
  const lesson = 7
  await page.goto(`./#/practice/N5/vocab/${lesson}`)
  for (let i = 0; i < 15; i++) {
    const question = page.getByTestId('question')
    await expect(question).toBeVisible()
    if ((await question.getAttribute('data-type')) !== 'typedReading') {
      expect(await answerOne(page)).toBe(true)
      continue
    }
    const word = (await question.locator('.sheet .sr-only, .q-text').first().textContent()) ?? ''
    // The 〜 of 〜時 stands beside the squares.
    const item = vocab.find((v) => v.lesson === lesson && v.word.replaceAll('〜', '') === word)
    expect(item, `word on screen: ${word}`).toBeTruthy()
    const input = page.getByTestId('reading-input')
    await input.pressSequentially(toRomaji(item!.reading))
    // The IME keeps a final n as typed until the next key; the answer check reads it as ん.
    const shown = item!.reading.endsWith('ん') ? `${item!.reading.slice(0, -1)}n` : item!.reading
    await expect(input).toHaveValue(shown)
    await input.press('Enter')
    await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'true')
    return
  }
  throw new Error('no typing question appeared in the session')
})

test('the conjugation guide, a word table and the drill work on a phone', { tag: '@live' }, async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.addInitScript(() => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en' }, version: 1 }))
  })

  // The guide: every form with its level, rules for the three groups, exceptions and grammar links.
  await page.goto('./#/learn')
  await page.getByTestId('conjugation-link').click()
  await expect(page.getByTestId('conjugation-page')).toBeVisible()
  for (const form of VERB_FORMS) await expect(page.getByTestId(`form-${form}`)).toBeVisible()
  const te = page.getByTestId('form-te')
  await te.locator('summary').click()
  await expect(te).toContainText('N5')
  await expect(te).toContainText('Group 1')
  await expect(te).toContainText('Exception')
  await expect(te.locator('a[href*="/grammar/"]').first()).toBeVisible()
  await expect(page.getByTestId('form-passive')).toContainText('N4')
  await expect(page.getByTestId('lookalikes').locator('> div')).toHaveCount(17)
  await expect(page.getByTestId('irregular-table')).toContainText('できる')
  await expect(page.getByTestId('adj-form-past')).toContainText('かった')
  expect(await page.locator('[data-testid="conjugation-page"] ruby rt').count()).toBeGreaterThan(50)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

  // A grammar link from the guide opens that grammar point.
  await te.locator('a[href*="/grammar/"]').first().click()
  await expect(page.getByTestId('grammar-page')).toBeVisible()

  // A verb in a lesson links to its page with all fifteen forms.
  const iku = vocab.find((v) => v.word === '行く')!
  await page.goto(`./#/level/N5/vocab/${iku.lesson}`)
  await page.locator(`[id="${iku.id}"]`).getByTestId('word-link').click()
  await expect(page.getByTestId('word-page')).toBeVisible()
  await expect(page.getByTestId('word-group')).toContainText('Group 1')
  await expect(page.locator('[data-testid="conj-table"] tr[data-form]')).toHaveCount(15)
  await expect(page.locator('tr[data-form="te"]')).toContainText('って')
  await expect(page.getByTestId('conj-table')).toContainText('Exception')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

  // The drill: only the て-form, typed answers only.
  await page.goto('./#/conjugation/drill')
  await expect(page.getByTestId('accuracy-none')).toBeVisible()
  await page.getByTestId('forms-none').click()
  await page.getByTestId('pick-te').click()
  await page.getByTestId('kind-mc').click()
  await page.getByTestId('kind-group').click()
  await page.getByTestId('drill-start').click()

  const question = page.getByTestId('question')
  const input = page.getByTestId('reading-input')
  for (let i = 0; i < 10; i++) {
    await expect(question).toHaveAttribute('data-kind', 'type')
    // The word on screen, without its furigana.
    const word = await page.getByTestId('type-word').locator('[lang="ja"]').first().evaluate((el) => {
      const copy = el.cloneNode(true) as HTMLElement
      // The squares are a picture of the word, which stands once in the page as text.
      copy.querySelectorAll('rt, [aria-hidden="true"]').forEach((x) => x.remove())
      return copy.textContent ?? ''
    })
    const item = vocab.find((v) => v.verbGroup !== undefined && (v.word === word || `${v.word}する` === word))
    expect(item, `word on screen: ${word}`).toBeTruthy()
    const reading = item!.word === word ? item!.reading : `${item!.reading}する`
    const answer = conjugate(word, reading, item!.verbGroup as 1 | 2 | 3, 'te')!
    if (i === 0) {
      // A wrong answer shows the right form and the rule.
      await input.fill('まちがい')
      await input.press('Enter')
      await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'false')
      await expect(page.getByTestId('explain')).toContainText(/Group [123]/)
    } else {
      await input.fill(answer.reading)
      await input.press('Enter')
      await expect(page.getByTestId('feedback')).toHaveAttribute('data-correct', 'true')
    }
    await page.getByTestId('next').click()
  }
  await expect(page.getByTestId('session-summary')).toContainText('90%')

  // Accuracy is tracked per form, and the mistake is on the Mistakes list.
  await page.getByRole('link', { name: en['practice.summary.done'] }).click()
  await expect(page.getByTestId('accuracy-te')).toContainText('9 / 10')
  await page.goto('./#/mistakes')
  await expect(page.getByTestId('mistakes-list')).toContainText('て形')

  expect(errors).toEqual([])
})

test('the foundations, kanji, topics, exam skills, mock test and study path work on a phone', { tag: '@live' }, async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('dialog', (d) => d.accept())
  await page.addInitScript(() => {
    if (!localStorage.getItem('jlpt.settings.v1')) localStorage.setItem('jlpt.settings.v1', JSON.stringify({ state: { lang: 'en' }, version: 1 }))
  })
  const noOverflow = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

  // Home suggests the next step of the study path; the Learn tab lists every module.
  await page.goto('./')
  await expect(page.getByTestId('next-step')).toBeVisible()
  await page.getByRole('link', { name: en['nav.learn'], exact: true }).first().click()
  await expect(page.getByTestId('path-N5')).toBeVisible()
  // (A chapter that starts from Chinese is only for readers of Chinese.)
  for (const x of topics) await expect(page.getByTestId(`topic-link-${x.id}`)).toHaveCount('for' in x ? 0 : 1)
  await expect(page.getByTestId('topic-link-particles')).toBeVisible()
  await expect(page.getByTestId('conjugation-link')).toBeVisible()
  await noOverflow()

  // Kana: every chart group, a character opens with its stroke order, and the skip test starts.
  await page.getByTestId('kana-link').click()
  for (const g of ['seion', 'dakuon', 'handakuon', 'yoon', 'sokuon']) await expect(page.getByTestId(`kana-group-${g}`)).toBeVisible()
  await page.getByTestId('kana-あ').click()
  const detail = page.getByTestId('kana-detail')
  await expect(detail.getByTestId('stroke-order')).toBeVisible()
  expect(await detail.locator('path.stroke-draw').count()).toBe(3)
  await page.keyboard.press('Escape')
  await expect(detail).toBeHidden()
  await noOverflow()
  await page.getByTestId('kana-test').click()
  await page.getByTestId('kana-test-start').click()
  await expect(page.getByTestId('test').getByTestId('question')).toHaveAttribute('data-kind', 'mc')

  // Pitch accent: diagrams for 箸, 橋 and 端.
  await page.goto('./#/topic/pitch-accent')
  const pitch = page.getByTestId('pitch').first()
  // Extra material is folded under "More": open the one that holds the diagrams.
  if (!(await pitch.isVisible())) await page.locator('details', { has: pitch }).locator('summary').click()
  await expect(pitch).toBeVisible()
  expect(await page.getByTestId('pitch').count()).toBeGreaterThanOrEqual(3)
  await noOverflow()

  // A core topic: reference page with furigana, then its drill to the end.
  await page.goto('./#/learn')
  await page.getByTestId('topic-link-particles').click()
  await expect(page.getByTestId('topic-particles')).toBeVisible()
  expect(await page.locator('[data-testid="topic-particles"] ruby rt').count()).toBeGreaterThan(20)
  await noOverflow()
  await page.getByTestId('topic-drill').click()
  let answered = 0
  for (; answered < 30; answered++) if (!(await answerOne(page))) break
  expect(answered).toBeGreaterThanOrEqual(5)
  await expect(page.getByTestId('session-summary')).toBeVisible()

  // Kanji: the level tab, a lesson, a kanji page with animated stroke order, and kanji practice.
  await page.goto('./#/level/N5?tab=kanji')
  await page.getByTestId('lesson-1').click()
  await page.locator('[data-testid^="kanji-n5-k-"]').first().click()
  const kanji = page.getByTestId('kanji-detail')
  await expect(kanji.getByTestId('stroke-order')).toBeVisible()
  expect(await kanji.locator('path.stroke-draw').count()).toBeGreaterThan(0)
  await expect(kanji.getByText(en['kanji.compounds'], { exact: true })).toBeVisible()
  await noOverflow()
  await page.goto('./#/practice/N5/kanji/1')
  for (answered = 0; answered < 30; answered++) if (!(await answerOne(page))) break
  expect(answered).toBeGreaterThanOrEqual(5)

  // Reading: a short passage, all questions answered, checked and scored.
  await page.goto('./#/level/N5?tab=reading')
  await page.getByTestId('reading-short').click()
  await page.locator('[data-testid^="entry-n5-"]').first().click()
  await expect(page.getByTestId('passage')).toBeVisible()
  const firsts = page.locator('[data-testid="option-0"]')
  for (let i = 0; i < (await firsts.count()); i++) await firsts.nth(i).click()
  await page.getByTestId('reading-check').click()
  await expect(page.getByTestId('reading-score')).toBeVisible()
  await noOverflow()

  // Listening: the player, the TTS notice, an answer and its explanation.
  await page.goto('./#/level/N5?tab=listening')
  await page.getByTestId('listening-task').click()
  await page.locator('[data-testid^="entry-n5-ls-"]').first().click()
  const player = page.getByTestId('player')
  await expect(player).toContainText(en['listen.device'])
  await player.getByTestId('transcript-toggle').click()
  await expect(player.getByTestId('transcript')).toBeVisible()
  await page.getByTestId('option-0').click()
  await expect(page.getByTestId('feedback')).toBeVisible()
  await noOverflow()

  // The test guide: sections with timing, scoring with pass marks, sources on jlpt.jp.
  await page.goto('./#/guide/N5')
  await expect(page.getByTestId('guide-sections')).toContainText('20')
  await expect(page.getByTestId('guide-scoring')).toContainText('180')
  expect(await page.getByTestId('guide-sources').locator('a[href*="jlpt.jp"]').count()).toBeGreaterThan(0)
  await noOverflow()

  // The mock test: timed, section by section, then a score report per section.
  await page.goto('./#/mock/N5')
  await expect(page.getByTestId('mock-plan')).toBeVisible()
  await page.getByTestId('mock-start').click()
  for (let section = 0; section < 5; section++) {
    const test = page.getByTestId('test')
    await expect(test.or(page.getByTestId('mock-result'))).toBeVisible()
    if (await page.getByTestId('mock-result').isVisible()) break
    await expect(test.getByLabel(en['checkpoint.timeLeft'])).toBeVisible()
    await page.getByTestId('test-list').click()
    await test.getByLabel(en['checkpoint.sections']).locator('button').last().click()
    await page.getByTestId('finish').click()
    const result = page.getByTestId('mock-result')
    await expect(page.getByTestId('mock-continue').or(result)).toBeVisible()
    if (await page.getByTestId('mock-continue').isVisible()) await page.getByTestId('mock-continue').click()
  }
  await expect(page.getByTestId('mock-result')).toBeVisible()
  await expect(page.getByTestId('mock-section-languageReading')).toBeVisible()
  await expect(page.getByTestId('mock-section-listening')).toBeVisible()

  // The study path counts what was done above.
  await page.goto('./#/path/N5')
  await expect(page.getByTestId('path')).toBeVisible()
  await expect(page.getByTestId('path-next')).toBeVisible()
  await noOverflow()

  expect(errors).toEqual([])
})
