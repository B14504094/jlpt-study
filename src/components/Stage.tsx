/**
 * One question fills the screen (practice, reviews, tests): a bar at the top, the question and its answers as one group
 * in the middle, and under it the room for what follows: the controls of a question, then its feedback. The group never
 * changes size when it is answered and the room below has none of its own, so nothing moves (styles/practice.css).
 */
import { createContext, useContext, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useT } from '../i18n/index.ts'
import { ProgressBar } from './ui.tsx'

const UnderSlot = createContext<HTMLElement | null>(null)

/** What a question needs under its group: a Check button, tiles to choose from. Outside a stage (a review list): nothing. */
export function Under({ children }: { children: ReactNode }) {
  const el = useContext(UnderSlot)
  return el ? createPortal(children, el) : null
}

export function Stage({
  bar,
  children,
  under,
  top,
  room,
  testid,
}: {
  bar: ReactNode
  children: ReactNode
  under?: ReactNode
  /** Start near the top instead of the middle: `phone` when a keyboard comes up, `always` for a card that grows. */
  top?: 'phone' | 'always'
  /** The least height kept free under the group (CSS length). */
  room?: string
  testid?: string
}) {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  return (
    <div className="stage" data-top={top} style={room ? ({ '--room': room } as CSSProperties) : undefined} data-testid={testid}>
      <div className="stage-bar">{bar}</div>
      <UnderSlot.Provider value={slot}>
        <div className="stage-main">
          <div className="stage-group">{children}</div>
          <div className="stage-after">
            <div className="stage-under">
              <div ref={setSlot} className="empty:hidden" />
              {under}
            </div>
          </div>
        </div>
      </UnderSlot.Provider>
    </div>
  )
}

/** The bar: the way out, how far the learner is, and what a test adds (its clock). */
export function StageBar({ quit, value, max, count, children }: { quit: ReactNode; value: number; max: number; count: ReactNode; children?: ReactNode }) {
  return (
    <>
      {quit}
      <ProgressBar value={value} max={max} className="min-w-8 flex-1" />
      {count}
      {children}
    </>
  )
}

/** The keys of this screen, for those who have a keyboard. */
export function Keys({ children }: { children: ReactNode }) {
  const t = useT()
  return (
    <p className="mt-6 hidden text-xs text-soft lg:block" data-testid="session-keys">
      <span className="sr-only">{t('practice.keysTitle')} </span>
      {children}
    </p>
  )
}
