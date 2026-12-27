/** The line on Home that says when the level is finished and when the next JLPT is, and the words it shares with its page. */
import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { LevelOutline } from '../data/index.ts'
import type { Level } from '../data/schema.ts'
import { useLang, useT, type Lang, type T } from '../i18n/index.ts'
import { estimate, when, type Counted, type Estimate } from '../lib/estimate.ts'
import { guessCity, nextExam, type City } from '../lib/exams.ts'
import { pathInput, pathTotals } from '../lib/path.ts'
import { readerPath } from '../lib/readerPath.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'

/** Where the learner takes the exam: what they chose, or a guess. */
export const useCity = (): City => useSettings((s) => s.examCity) ?? guessCity()

/** The estimate from the saved progress; the levels whose outlines are here are counted to the step. */
export function useEstimate(outlines: readonly LevelOutline[]): Estimate {
  const p = useProgress()
  const reader = useSettings((s) => s.reader)
  return useMemo(() => {
    const counted: Counted = {}
    for (const o of outlines) if (o.path) counted[o.level] = pathTotals(readerPath(o.path, reader), pathInput(o, { ...p, passed: p.checkpoints[o.level]?.passed ?? false }))
    return estimate(p, reader, counted)
  }, [outlines, p, reader])
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const monthName = (lang: Lang, month: number): string | number => (lang === 'en' ? MONTHS[month - 1] : month)

/** When a level is finished, or why there is no estimate yet: "約 2027 年 2–3 月學完". A line never ends inside the months. */
export function finishText(t: T, lang: Lang, e: Estimate, level: Level): ReactNode {
  const finish = e.finish[level]
  if (!finish) return t(e.state === 'paused' ? 'progress.paused' : 'progress.soon')
  const w = when(finish)
  if (w.kind === 'far') return t('progress.far')
  if (w.kind === 'years') {
    const years = Math.floor(w.halves / 2)
    const span = years === 0 ? t('progress.halfYear') : t(w.halves % 2 ? 'progress.yearsHalf' : 'progress.years', { n: years })
    return t('progress.finishIn', { span })
  }
  const [y, m] = w.from
  const [y2, m2] = w.to
  const vars = { y, m: monthName(lang, m), y2, m2: monthName(lang, m2) }
  const [before, after] = t('progress.finish', { when: '\n' }).split('\n')
  const months = t(y !== y2 ? 'progress.months.years' : m !== m2 ? 'progress.months' : 'progress.month', vars)
  return (
    <>
      {before}
      {/* Two years are long: a line may end between them. */}
      {(y !== y2 ? months.split(/(?<=–)/) : [months]).map((part, i) => (
        <span key={i} className="whitespace-nowrap">
          {part}
        </span>
      ))}
      {after}
    </>
  )
}

/** 2027 年 7 月 4 日. */
export function dateText(t: T, lang: Lang, date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return t('progress.date', { y, m: monthName(lang, m), d })
}

/** One quiet line; a press opens the page about it. `outline`: of the level Home shows, once it is there. */
export function EstimateLine({ outline }: { outline?: LevelOutline }) {
  const t = useT()
  const lang = useLang()
  const e = useEstimate(useMemo(() => (outline ? [outline] : []), [outline]))
  const exam = nextExam(useCity())
  const date = dateText(t, lang, exam.date)
  return (
    <Link to="/progress" className="home-when" data-testid="estimate-line">
      {/* Without an estimate, only the exam: the page behind it says when there will be one. */}
      {e.state === 'ready' && (
        <span>
          {e.current} {finishText(t, lang, e, e.current!)} ‧
        </span>
      )}
      <span className="whitespace-nowrap">{t('progress.exam.on', { date: exam.official ? date : t('progress.exam.expected', { date }) })}</span>
    </Link>
  )
}
