/**
 * Review: traces of the learner-state logic (SRS, mistakes, checkpoint and placement unlocks,
 * export / reset / import, storage failures, streak maths), run against the real store and lib code.
 *
 *   npx tsx scripts/review/logic.ts <mode> < /dev/null
 *
 * modes (one process each, because the store reads localStorage when it is first imported):
 *   main     working storage: the five flows, backup validation, a second tab, streaks
 *   quota    localStorage.setItem throws QuotaExceededError
 *   corrupt  the saved progress is not JSON
 *   shape    the saved progress is JSON of the wrong shape (cards: null)
 *   version  the saved progress has another persist version
 *   london   TZ=Europe/London: longest streak across the clock changes
 */
const mode = process.argv[2] ?? 'main'
if (mode === 'london') process.env.TZ = 'Europe/London'

const KEY = 'jlpt.progress.v1'
const mem = new Map<string, string>()
let failWrites = false
const fake = {
  getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
  setItem: (k: string, v: string) => {
    if (failWrites) {
      const e = new Error('The quota has been exceeded.')
      e.name = 'QuotaExceededError'
      throw e
    }
    mem.set(k, v)
  },
  removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(),
  key: () => null,
  length: 0,
}
Object.defineProperty(globalThis, 'localStorage', { value: fake, configurable: true, writable: true })
Object.defineProperty(globalThis, 'window', { value: { localStorage: fake }, configurable: true, writable: true })

if (mode === 'quota') failWrites = true
if (mode === 'corrupt') mem.set(KEY, '{"state":{"cards":{"n5-v-0001":{"ef":2.5,"iv":6')
if (mode === 'shape') mem.set(KEY, JSON.stringify({ state: { cards: null, mistakes: [], days: {}, unlocked: 'N5' }, version: 1 }))
if (mode === 'version') {
  mem.set(KEY, JSON.stringify({ state: { cards: { 'n5-v-0001': { ef: 2.5, iv: 6, reps: 2, due: 20000, lapses: 0 } }, mistakes: {}, days: { '2026-01-01': 5 }, checkpoints: {}, unlocked: ['N5', 'N4'], conj: {}, done: {} }, version: 2 }))
}

const out: { name: string; ok: boolean; detail: string }[] = []
const check = (name: string, ok: boolean, detail = '') => {
  out.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`)
}
const note = (name: string, detail: string) => console.log(`NOTE  ${name}  — ${detail}`)

const srs = await import('../../src/lib/srs.ts')
const streak = await import('../../src/lib/streak.ts')
const { useProgress, pickProgress, EMPTY_PROGRESS } = await import('../../src/store/progress.ts')
const backup = await import('../../src/lib/backup.ts')
const { LEVELS } = await import('../../src/data/schema.ts')

const st = () => useProgress.getState()
const today = srs.dayNumber()

if (mode === 'main') {
  // ---------- 1. new card → answers → schedule ----------
  let c = srs.review(undefined, 4, today)
  check('SRS first correct answer: 1 day', c.iv === 1 && c.due === today + 1 && c.reps === 1 && c.ef === 2.5, JSON.stringify(c))
  c = srs.review(c, 4, today + 1)
  check('SRS second correct answer: 6 days', c.iv === 6 && c.due === today + 7, JSON.stringify(c))
  c = srs.review(c, 4, today + 7)
  check('SRS third correct answer: 15 days (6 × 2.5)', c.iv === 15, JSON.stringify(c))
  const lapse = srs.review(c, 1, today + 22)
  check('SRS wrong answer: due today, reps 0, lapse counted', lapse.iv === 0 && lapse.due === today + 22 && lapse.reps === 0 && lapse.lapses === 1, JSON.stringify(lapse))
  let e = srs.newCard(today)
  const efs: number[] = []
  for (let i = 0; i < 4; i++) {
    e = srs.review(e, 1, today)
    efs.push(e.ef)
  }
  check('SRS ease never below 1.3', efs.every((x) => x >= 1.3), `ease after 1–4 wrong answers: ${efs.join(', ')}`)
  let r = e
  const ivs: number[] = []
  for (let i = 0; i < 6; i++) {
    r = srs.review(r, 4, r.due)
    ivs.push(r.iv)
  }
  note('SRS after two or more wrong answers', `ease stays ${r.ef} for good (a right answer is grade 4 = +0); intervals then go ${ivs.join(' → ')} days`)
  check('SRS ease bounds on "easy"', srs.review({ ef: 2.5, iv: 6, reps: 2, due: today, lapses: 0 }, 5, today).ef === 2.6)

  // the store: the same word answered correctly several times on one day
  st().reset()
  const id = 'n5-v-0001'
  const sameDay: number[] = []
  for (let i = 0; i < 5; i++) {
    st().answer([id], 4)
    sameDay.push(st().cards[id].iv)
  }
  check(
    'store.answer() on a card that is NOT due leaves its schedule alone',
    sameDay[1] === 1,
    `five correct answers on one day give intervals ${sameDay.join(' → ')} days (due ${st().cards[id].due - today} days from now, reps ${st().cards[id].reps})`,
  )
  check('store.answer() counts answers for the streak', Object.values(st().days)[0] === 5)
  check('isLearned after one correct answer', srs.isLearned(st().cards[id]))
  st().answer([id], 1)
  check('one wrong answer un-learns the card (reps 0)', !srs.isLearned(st().cards[id]), JSON.stringify(st().cards[id]))

  // review queue
  st().reset()
  const cards: Record<string, ReturnType<typeof srs.newCard>> = {}
  for (let i = 0; i < 30; i++) cards[`x-${String(i).padStart(2, '0')}`] = { ef: 2.5, iv: 1, reps: 1, due: today - i, lapses: 0 }
  cards.future = { ef: 2.5, iv: 5, reps: 2, due: today + 1, lapses: 0 }
  const due = srs.dueIds(cards, today)
  check('dueIds: only due cards, most overdue first', due.length === 30 && due[0] === 'x-29' && !due.includes('future'))

  // ---------- 2. wrong answer → Mistakes → practise → cleared ----------
  st().reset()
  st().answer(['n5-v-0002'], 1)
  check('wrong answer goes to Mistakes', st().mistakes['n5-v-0002']?.n === 1)
  st().answer(['n5-v-0002'], 1)
  check('second miss increments the count', st().mistakes['n5-v-0002']?.n === 2)
  st().answer(['n5-v-0002'], 4)
  check('a right answer in normal practice keeps it in Mistakes', !!st().mistakes['n5-v-0002'])
  st().answer(['n5-v-0002'], 4, { clearMistake: true })
  check('a right answer in Mistakes practice clears it', !st().mistakes['n5-v-0002'])
  st().addMistakes(['n5-g-001', 'n5-v-0003#te'])
  st().removeMistake('n5-g-001')
  check('addMistakes / removeMistake', !st().mistakes['n5-g-001'] && st().mistakes['n5-v-0003#te']?.n === 1)
  check('addMistakes does not create SRS cards (weak items of a test are not scheduled)', st().cards['n5-v-0003#te'] === undefined)

  // ---------- 3. checkpoint 70% → unlock ----------
  const { scoreCheckpoint, PASS_MARK } = await import('../../src/lib/checkpoint.ts')
  const fakeQs = (n: number) => Array.from({ length: n }, (_, i) => ({ kind: 'mc', qid: `q${i}`, itemIds: [`i${i}`], options: [], answer: 0, section: 'grammar' })) as never
  const mark = (n: number, right: number) => scoreCheckpoint(fakeQs(n), Array.from({ length: n }, (_, i) => (i < right ? 0 : 1)))
  check('pass mark is 70', PASS_MARK === 70)
  check('38 questions: 27 right passes (71%), 26 fails (68%)', mark(38, 27).passed && mark(38, 27).percent === 71 && !mark(38, 26).passed)
  check('41 questions: 29 right passes (70%), 28 fails (68%)', mark(41, 29).passed && mark(41, 29).percent === 70 && !mark(41, 28).passed)
  check('43 questions: 31 right passes, 30 fails (69.8% is not rounded up)', mark(43, 31).passed && !mark(43, 30).passed && mark(43, 30).percent === 69)
  check('unanswered questions count as wrong and are listed as weak', mark(10, 0).weakIds.length === 10 && scoreCheckpoint(fakeQs(3), [null, undefined, 0]).correct === 1)
  st().reset()
  st().recordCheckpoint('N5', 68, false)
  check('failed checkpoint: next level stays locked', !st().unlocked.includes('N4') && st().checkpoints.N5?.attempts === 1 && st().checkpoints.N5?.passed === false)
  st().recordCheckpoint('N5', 71, true)
  check('passed checkpoint: next level unlocked, badge kept', st().unlocked.includes('N4') && st().checkpoints.N5?.passed === true && st().checkpoints.N5?.best === 71)
  st().recordCheckpoint('N5', 40, false)
  check('a later failed retake keeps the pass, the best score and the unlock', st().checkpoints.N5?.passed === true && st().checkpoints.N5?.best === 71 && st().unlocked.includes('N4') && st().checkpoints.N5?.attempts === 3)
  st().recordCheckpoint('N1', 90, true)
  check('passing N1 unlocks nothing further and does not crash', st().unlocked.length === 2 && st().checkpoints.N1?.passed === true)

  // ---------- 4. placement → unlock (the arithmetic of src/pages/Placement.tsx) ----------
  const { scorePlacement } = await import('../../src/lib/checkpoint.ts')
  const placement = (rightPerLevel: number[]) => {
    const qs = LEVELS.flatMap((level) => Array.from({ length: 10 }, (_, i) => ({ kind: 'mc', qid: `${level}-${i}`, itemIds: [], options: [], answer: 0, level })))
    const answers = LEVELS.flatMap((_, li) => Array.from({ length: 10 }, (_, i) => (i < rightPerLevel[li] ? 0 : 1)))
    const result = scorePlacement(qs as never, answers)
    const tested = result.levels.map((l) => l.level)
    const top = tested[tested.length - 1]
    const after = result.clearedAll && top ? LEVELS[LEVELS.indexOf(top) + 1] : undefined
    const from = result.recommended ?? 'N5'
    return { from, open: LEVELS.slice(0, LEVELS.indexOf(after ?? from) + 1), clearedAll: result.clearedAll }
  }
  const p1 = placement([10, 8, 5, 0, 0])
  check('placement: N5 and N4 passed, N3 failed → start at N3, N5–N3 open', p1.from === 'N3' && p1.open.join() === 'N5,N4,N3')
  const p2 = placement([6, 10, 10, 10, 10])
  check('placement: N5 failed (6/10) → start at N5 whatever comes later', p2.from === 'N5' && p2.open.join() === 'N5')
  const p3 = placement([7, 7, 7, 7, 7])
  check('placement: 7/10 everywhere → everything open, start at N1', p3.clearedAll && p3.from === 'N1' && p3.open.length === 5)
  st().reset()
  st().unlock(p1.open as never)
  check('store.unlock: levels added once', st().unlocked.join() === 'N5,N4,N3')
  st().unlock(['N4'] as never)
  check('store.unlock: no duplicates', st().unlocked.join() === 'N5,N4,N3')

  // ---------- 5. export → reset → import ----------
  st().reset()
  st().answer(['n5-v-0001', 'n5-g-001'], 4)
  st().answer(['n5-v-0002'], 1)
  st().answer(['n5-v-0003#te'], 4)
  st().recordConj('te', true)
  st().recordConj('group', false)
  st().recordCheckpoint('N5', 82, true)
  st().markDone('mock:N5', 64)
  st().markDone('kana', 95)
  st().markDone('n5-r-001')
  const before = JSON.parse(JSON.stringify(pickProgress(st())))
  const settings = { lang: 'zh-Hant', showBoth: true, furigana: 'tap', romaji: true, theme: 'dark', unlockAll: true, timer: false, listenRate: '0.7' } as never
  const file = JSON.stringify(backup.buildExport(pickProgress(st()), settings), null, 2)
  st().reset()
  check('reset empties progress', JSON.stringify(pickProgress(st())) === JSON.stringify(EMPTY_PROGRESS))
  const parsed = backup.parseExport(file)
  check('export file parses', !!parsed)
  if (parsed) {
    st().replace({ ...parsed.progress, unlocked: [...new Set(['N5' as const, ...parsed.progress.unlocked])] } as never)
    const after = JSON.parse(JSON.stringify(pickProgress(st())))
    check('export → reset → import restores cards, mistakes, days, checkpoints, unlocks, conjugation tallies and finished activities', JSON.stringify(after) === JSON.stringify(before))
    check('settings travel with the file', JSON.stringify(parsed.settings) === JSON.stringify(settings))
    const saved = JSON.parse(mem.get(KEY)!)
    check('the imported state is what is saved', JSON.stringify(saved.state) === JSON.stringify(before) && saved.version === 1)
  }
  const old = JSON.parse(file)
  delete old.progress.conj
  delete old.progress.done
  delete old.settings
  const oldParsed = backup.parseExport(JSON.stringify(old))
  check('an old export (no conj, no done, no settings) is accepted with empty defaults', !!oldParsed && JSON.stringify(oldParsed.progress.conj) === '{}' && JSON.stringify(oldParsed.progress.done) === '{}')
  const bad: [string, unknown][] = [
    ['not JSON', 'hello'],
    ['empty file', ''],
    ['another app', { ...JSON.parse(file), app: 'other' }],
    ['a newer version', { ...JSON.parse(file), version: 2 }],
    ['no progress', { app: 'jlpt-study', version: 1, exportedAt: 'x' }],
    ['card with ease 0.5', { ...JSON.parse(file), progress: { ...JSON.parse(file).progress, cards: { a: { ef: 0.5, iv: 1, reps: 1, due: 1, lapses: 0 } } } }],
    ['unknown level', { ...JSON.parse(file), progress: { ...JSON.parse(file).progress, unlocked: ['N6'] } }],
    ['bad day key', { ...JSON.parse(file), progress: { ...JSON.parse(file).progress, days: { yesterday: 3 } } }],
    ['score 140', { ...JSON.parse(file), progress: { ...JSON.parse(file).progress, done: { kana: { at: 1, score: 140 } } } }],
  ]
  for (const [name, value] of bad) check(`import rejects: ${name}`, backup.parseExport(typeof value === 'string' ? value : JSON.stringify(value)) === undefined)
  const loose: [string, unknown][] = [
    ['ease 1.0 (below the 1.3 floor)', { a: { ef: 1, iv: 1, reps: 1, due: 1, lapses: 0 } }],
    ['interval 2.5 days and due on day 0', { a: { ef: 2.5, iv: 2.5, reps: 1, due: 0, lapses: 0 } }],
    ['due 9e15 days from now', { a: { ef: 2.5, iv: 1, reps: 1, due: 9007199254740991, lapses: 0 } }],
  ]
  for (const [name, cardsIn] of loose) {
    const ok = backup.parseExport(JSON.stringify({ ...JSON.parse(file), progress: { ...JSON.parse(file).progress, cards: cardsIn } })) !== undefined
    note(`import accepts: ${name}`, String(ok))
  }

  // ---------- a second tab ----------
  st().reset()
  st().answer(['a'], 4)
  const otherTab = JSON.parse(mem.get(KEY)!)
  otherTab.state.cards.b = { ef: 2.5, iv: 1, reps: 1, due: today + 1, lapses: 0 }
  otherTab.state.unlocked = ['N5', 'N4']
  mem.set(KEY, JSON.stringify(otherTab)) // what another tab of the site would have written
  st().answer(['c'], 4)
  const merged = JSON.parse(mem.get(KEY)!).state
  check('progress saved by another tab survives the next answer in this tab', !!merged.cards.b && merged.unlocked.includes('N4'), `saved cards now: ${Object.keys(merged.cards).join(', ')}; unlocked: ${merged.unlocked.join(', ')}`)

  // ---------- streak ----------
  const days: Record<string, number> = {}
  const d0 = new Date(2026, 5, 10, 12)
  for (let i = 0; i < 5; i++) days[srs.dayKey(new Date(d0.getTime() - i * srs.DAY_MS))] = 3
  check('current streak: 5 days ending today', streak.currentStreak(days, new Date(2026, 5, 10, 0, 5)) === 5 && streak.currentStreak(days, new Date(2026, 5, 10, 23, 55)) === 5)
  check('current streak: still 5 the next day before studying, 0 the day after', streak.currentStreak(days, new Date(2026, 5, 11, 9)) === 5 && streak.currentStreak(days, new Date(2026, 5, 12, 9)) === 0)
  check('longest streak', streak.longestStreak({ ...days, '2026-01-01': 1, '2026-01-02': 1 }) === 5)
  check('dayNumber: 23:59 and 00:00 are different days, 00:00 and 23:59 the same', srs.dayNumber(new Date(2026, 5, 10, 23, 59)) + 1 === srs.dayNumber(new Date(2026, 5, 11, 0, 0)) && srs.dayNumber(new Date(2026, 5, 11, 0, 0)) === srs.dayNumber(new Date(2026, 5, 11, 23, 59)))
}

if (mode === 'quota') {
  let threw = ''
  try {
    st().answer(['n5-v-0001'], 4)
  } catch (e) {
    threw = (e as Error).name
  }
  check('store.answer() does not throw when the browser refuses to save', threw === '', `threw ${threw || 'nothing'}; the answer is in memory: ${!!st().cards['n5-v-0001']}; saved: ${mem.has(KEY)}`)
  let threw2 = ''
  try {
    st().answer(['n5-v-0001'], 4)
    st().answer(['n5-v-0001'], 4)
  } catch (e) {
    threw2 = (e as Error).name
  }
  note('a learner who clicks the same answer again (no feedback appeared)', `card now: ${JSON.stringify(st().cards['n5-v-0001'])} ${threw2}`)
  let threw3 = ''
  try {
    st().replace({ ...EMPTY_PROGRESS })
  } catch (e) {
    threw3 = (e as Error).name
  }
  check('import (store.replace) does not throw when saving fails', threw3 === '', `threw ${threw3 || 'nothing'}`)
}

if (mode === 'corrupt') {
  check('corrupted saved progress: the app starts with empty progress', JSON.stringify(pickProgress(st())) === JSON.stringify(EMPTY_PROGRESS))
  const kept = mem.get(KEY)
  st().answer(['x'], 4)
  check('the unreadable save is kept somewhere before it is overwritten', [...mem.keys()].some((k) => k !== KEY && mem.get(k) === kept), `keys after the first answer: ${[...mem.keys()].join(', ')}`)
}

if (mode === 'shape') {
  const s = st()
  note('wrong-shape save is loaded as is', `cards=${JSON.stringify(s.cards)} mistakes=${JSON.stringify(s.mistakes)} unlocked=${JSON.stringify(s.unlocked)} checkpoints=${JSON.stringify(s.checkpoints)} done=${JSON.stringify(s.done)}`)
  let threw = ''
  try {
    srs.dueIds(s.cards, today)
  } catch (e) {
    threw = (e as Error).message
  }
  check('a save of the wrong shape cannot crash the pages (dueIds on the loaded cards)', threw === '', threw)
  let threw2 = ''
  try {
    ;(s.unlocked as unknown as string[]).includes('N4')
    Object.keys(s.checkpoints)
  } catch (e) {
    threw2 = (e as Error).message
  }
  check('missing fields fall back to defaults', threw2 === '', threw2)
}

if (mode === 'version') {
  check('a save with another persist version is migrated or kept', Object.keys(st().cards).length === 1, `cards loaded: ${Object.keys(st().cards).length}; unlocked: ${st().unlocked.join(',')}`)
  st().markDone('kana', 90)
  const saved = JSON.parse(mem.get(KEY)!)
  note('after the next write the stored save is', `version ${saved.version}, cards ${Object.keys(saved.state.cards).length}, days ${Object.keys(saved.state.days).length}`)
}

if (mode === 'london') {
  const mk = (from: Date, n: number) => {
    const days: Record<string, number> = {}
    for (let i = 0; i < n; i++) days[srs.dayKey(new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, 12))] = 1
    return days
  }
  const spring = mk(new Date(2026, 2, 25), 10) // 25 March – 3 April 2026; clocks go forward on 29 March
  const autumn = mk(new Date(2026, 9, 20), 10) // 20–29 October 2026; clocks go back on 25 October
  const summer = mk(new Date(2026, 5, 1), 10)
  check('Europe/London: 10 days in a row in June', streak.longestStreak(summer) === 10, `longestStreak = ${streak.longestStreak(summer)}`)
  check('Europe/London: 10 days in a row across the March clock change', streak.longestStreak(spring) === 10, `longestStreak = ${streak.longestStreak(spring)}, currentStreak = ${streak.currentStreak(spring, new Date(2026, 3, 3, 20))}`)
  check('Europe/London: 10 days in a row across the October clock change', streak.longestStreak(autumn) === 10, `longestStreak = ${streak.longestStreak(autumn)}, currentStreak = ${streak.currentStreak(autumn, new Date(2026, 9, 29, 20))}`)
  check('Europe/London: dayNumber steps by one over the clock changes', srs.dayNumber(new Date(2026, 2, 29, 12)) - srs.dayNumber(new Date(2026, 2, 28, 12)) === 1 && srs.dayNumber(new Date(2026, 9, 26, 0, 30)) - srs.dayNumber(new Date(2026, 9, 25, 23, 30)) === 1)
}

const failed = out.filter((x) => !x.ok)
console.log(`\n[${mode}] ${out.length - failed.length} passed, ${failed.length} failed`)
