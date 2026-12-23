/**
 * Questions a learner reported as debatable: kept on this device, exported from Settings as a JSON file to send on.
 */
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { safeStorage, syncAcrossTabs } from '../store/safeStorage.ts'
import { stripFurigana } from './furigana.ts'
import type { SpeedItem } from './speedRound.ts'
import type { Question, Txt } from './types.ts'
import { BUILD_COMMIT } from './version.ts'

/** What a report needs to know about a question. */
export interface Reportable {
  /** The question's lasting id (`fill:n5-g-001:2`), the same on every device. */
  id: string
  /** The kind of question: `fill`, `context`, `order` … */
  kind: string
  /** The words or grammar points it asks about. */
  items: string[]
  /** The question as shown, without furigana. */
  question: string
  options: string[]
  /** The answer the app marks as right. */
  answer: string
}

export interface Report extends Reportable {
  /** What the learner had chosen or typed (null: nothing yet). */
  chosen: string | null
  note?: string
  /** When (ISO). */
  at: string
  /** The version of the site. */
  build: string
}

const plain = (t: Txt | undefined): string => (!t ? '' : t.t === 'ja' ? stripFurigana(t.furi) : `${t.text.zhHant} / ${t.text.en}`)
const both = (t: { en: string; zhHant: string } | undefined) => (t ? `${stripFurigana(t.zhHant)} / ${stripFurigana(t.en)}` : '')
const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' ｜ ')

export function reportable(q: Question): Reportable {
  const base = { id: q.key ?? q.qid, items: q.itemIds }
  const ja = stripFurigana
  switch (q.kind) {
    case 'mc':
      return {
        ...base,
        kind: q.variant,
        question: join(both(q.ask), plain(q.prompt), q.audio && `♪ ${q.audio}`, both(q.hint), q.passage && `${q.passage.id}`, q.clip && `${q.clip.id}`),
        options: q.options.map(plain),
        answer: plain(q.options[q.answer]),
      }
    case 'order':
      return { ...base, kind: 'order', question: `${ja(q.prefix)}＿＿＿＿${ja(q.suffix)} (★ ${q.starSlot + 1})`, options: q.pieces.map(ja), answer: q.correct.map((i) => ja(q.pieces[i])).join('｜') }
    case 'build':
      return { ...base, kind: 'build', question: join(`${ja(q.start)}＿＿${ja(q.end)}`, both(q.translation)), options: q.tiles.map(ja), answer: q.orders.map((o) => o.map((i) => ja(q.tiles[i])).join('｜')).join(' ／ ') }
    case 'spot':
      return { ...base, kind: 'spot', question: q.parts.map(ja).join('｜'), options: q.parts.map(ja), answer: `${ja(q.parts[q.answer])} → ${ja(q.fix)}` }
    case 'type':
      return { ...base, kind: q.variant ?? (q.form ? 'conjType' : 'typedReading'), question: join(plain(q.sentence), q.audio ? `♪ ${q.audio}` : ja(q.base ?? q.word), q.pattern && ja(q.pattern), both(q.target), both(q.hint)), options: [], answer: [q.reading, ...(q.accept ?? [])].join(' ／ ') }
    case 'match':
    case 'memory':
      return { ...base, kind: q.kind, question: q.pairs.map((p) => plain(p.left)).join('、'), options: q.pairs.map((p) => plain(p.right)), answer: q.pairs.map((p) => `${plain(p.left)} = ${plain(p.right)}`).join('、') }
    case 'parts':
      return { ...base, kind: 'parts', question: join(both(q.meaning), q.readings.join('・')), options: q.tiles, answer: `${q.char} = ${q.answer.map((i) => q.tiles[i]).join(' + ')}` }
    case 'write':
      return { ...base, kind: 'write', question: q.char, options: [], answer: q.char }
    case 'flash':
      return { ...base, kind: 'flash', question: q.itemIds.join(), options: [], answer: '' }
  }
}

export function reportableSpeed(x: SpeedItem): Reportable {
  const options = x.options ?? (x.claim ? [x.claim] : [])
  return {
    id: `speed:${x.itemId}`,
    kind: 'speed',
    items: [x.itemId],
    question: plain(x.prompt),
    options: options.map((o) => plain(o)),
    answer: x.claim ? (x.answer === 0 ? 'yes' : 'no') : plain(x.options![x.answer]),
  }
}

/** The learner's answer in words: the option chosen, the text typed, the tiles in order. */
export function chosenText(q: Question, choice: number | string | null | undefined): string | null {
  if (choice === null || choice === undefined || choice === '') return null
  if (typeof choice === 'number') {
    if (q.kind === 'mc') return plain(q.options[choice])
    if (q.kind === 'order') return stripFurigana(q.pieces[choice] ?? '')
    if (q.kind === 'spot') return stripFurigana(q.parts[choice] ?? '')
    return String(choice)
  }
  const tiles = q.kind === 'build' || q.kind === 'parts' ? q.tiles : undefined
  return tiles ? choice.split(',').map((i) => stripFurigana(tiles[Number(i)] ?? '')).join('｜') : choice
}

// ---------- kept on this device ----------

export const REPORTS_KEY = 'jlpt.reports.v1'
/** The oldest reports make room for new ones past this many. */
export const MAX_REPORTS = 500
export const MAX_NOTE = 500

interface ReportsState {
  reports: Report[]
  add: (r: Reportable, chosen: string | null, note: string, now?: Date) => void
}

const isReport = (x: unknown): x is Report => !!x && typeof x === 'object' && typeof (x as Report).id === 'string' && Array.isArray((x as Report).options) && typeof (x as Report).at === 'string'

export const useReports = create<ReportsState>()(
  persist(
    (set) => ({
      reports: [],
      add: (r, chosen, note, now = new Date()) =>
        set((s) => {
          const text = note.trim().slice(0, MAX_NOTE)
          const report: Report = { ...r, chosen, ...(text ? { note: text } : {}), at: now.toISOString(), build: BUILD_COMMIT }
          return { reports: [...s.reports, report].slice(-MAX_REPORTS) }
        }),
    }),
    {
      name: REPORTS_KEY,
      version: 1,
      storage: createJSONStorage(() => safeStorage),
      partialize: (s) => ({ reports: s.reports }),
      merge: (stored, current) => {
        const list = (stored as { reports?: unknown } | undefined)?.reports
        return { ...current, reports: Array.isArray(list) ? list.filter(isReport) : [] }
      },
    },
  ),
)
syncAcrossTabs(REPORTS_KEY, () => useReports.persist.rehydrate())

/** The file to send: every report, newest last. */
export function reportsFile(reports: readonly Report[], now = new Date()) {
  return { app: 'jlpt-study', kind: 'question-reports', version: 1, exportedAt: now.toISOString(), reports }
}
