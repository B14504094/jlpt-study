/** The answers of a question: one ruled block. Right and wrong are shown by an icon, a word and a colour. */
import type { ReactNode } from 'react'
import { useT } from '../i18n/index.ts'
import { stripFurigana } from '../lib/furigana.ts'
import type { Txt } from '../lib/types.ts'
import { CheckIcon, CrossIcon } from './icons.tsx'

export type AnswerState = 'idle' | 'selected' | 'correct' | 'wrong' | 'dim'

/** How the block is laid out: `short` two in a row on a phone, `long` one in a row, `clause` parts of sentences. */
export type AnswerSize = 'short' | 'long' | 'clause'

const length = (furi: string) => [...stripFurigana(furi)].length

export function answerSize(options: readonly Txt[]): AnswerSize {
  if (options.some((o) => o.t === 'loc')) return 'long'
  const longest = Math.max(...options.map((o) => (o.t === 'ja' ? length(o.furi) : 0)))
  return longest <= 4 ? 'short' : longest <= 11 ? 'long' : 'clause'
}

export function Answers({ size, count, look, children }: { size: AnswerSize; count: number; look?: 'glyphs'; children: ReactNode }) {
  return (
    <div className="answers" data-size={size} data-n={count} data-look={look}>
      {children}
    </div>
  )
}

export function Answer({
  i,
  state,
  correct,
  disabled,
  pressed,
  label,
  onClick,
  testid = `option-${i}`,
  children,
}: {
  i: number
  state: AnswerState
  /** Once answered: is this the right one? */
  correct?: boolean
  disabled?: boolean
  pressed: boolean
  label?: string
  onClick: () => void
  testid?: string
  children: ReactNode
}) {
  return (
    <button type="button" className="answer" data-state={state} data-testid={testid} data-correct={correct} disabled={disabled} aria-pressed={pressed} aria-label={label} onClick={onClick}>
      <span className="answer-n">{i + 1}</span>
      <span className="answer-text">{children}</span>
      <ResultMark state={state} />
    </button>
  )
}

/** "Right" on the right answer, "Yours" on a wrong one that was chosen. */
export function ResultMark({ state, small = false, className = small ? 'inline-flex shrink-0' : 'mark' }: { state: AnswerState; small?: boolean; className?: string }) {
  const t = useT()
  if (state !== 'correct' && state !== 'wrong') return null
  const right = state === 'correct'
  return (
    <span className={className}>
      {right ? <CheckIcon aria-hidden /> : <CrossIcon aria-hidden />}
      {!small && <span aria-hidden="true">{t(right ? 'practice.mark.right' : 'practice.mark.yours')}</span>}
      <span className="sr-only">{t(right ? 'practice.correct' : 'practice.wrong')}</span>
    </span>
  )
}
