/**
 * The places for the study buddy. Off (or without a picture) they are nothing at all: a page is as it is without them.
 * On, they keep the room for the picture and its line from the start, so that nothing moves; the code and the picture
 * come after the page (src/buddy/).
 */
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { BUILT_IN } from '../data/buddyPictures.ts'
import type { Level } from '../data/schema.ts'
import { useT, type Key, type Vars } from '../i18n/index.ts'
import { useBuddy, type BuddyState } from '../store/buddy.ts'
import type { Outcome } from './Feedback.tsx'
import { ChevronRight } from './icons.tsx'

export type Moment =
  | { at: 'home'; level: Level; complete: boolean }
  /**
   * `practice`: a round that counts towards the break; `praised`: the page itself says that everything was right;
   * `passed`: a test or a mock exam that was passed.
   */
  | { at: 'result'; score: number; practice?: boolean; praised?: boolean; passed?: 'checkpoint' | 'test' }
  | { at: 'empty' }
  | { at: 'answer'; outcome: Outcome }

/** One short line, in the language of the page. */
export type Said = [Key, Vars?]

type Code = typeof import('../buddy/index.tsx')
let loaded: Code | undefined
export const loadBuddy = (): Promise<Code> => import('../buddy/index.tsx').then((m) => (loaded = m))

/** After the page itself: once it has loaded and the browser has nothing better to do. */
function whenQuiet(run: () => void): () => void {
  let over = false
  const go = () => !over && run()
  const idle = () => ('requestIdleCallback' in globalThis ? requestIdleCallback(go, { timeout: 1500 }) : setTimeout(go, 200))
  if (document.readyState === 'complete') idle()
  else addEventListener('load', idle, { once: true })
  return () => {
    over = true
    removeEventListener('load', idle)
  }
}

/** The buddy's code, once it is there. When it does not come (no connection), its place stays empty. */
function useCode(): Code | undefined {
  const [now, setNow] = useState(loaded)
  useEffect(() => {
    if (loaded) return
    let gone = false
    const stop = whenQuiet(() =>
      loadBuddy().then(
        (m) => !gone && setNow(m),
        () => {},
      ),
    )
    return () => {
      gone = true
      stop()
    }
  }, [])
  return now
}

export const buddyShown = (s: BuddyState) => s.on && s.pictures + BUILT_IN.length > 0

/** What it stands beside. Its line goes above that or under it; without `line` it says nothing. */
export function WithBuddy({ moment, line, children }: { moment: Moment | undefined; line?: 'above' | 'under'; children: ReactNode }) {
  const shown = useBuddy(buddyShown)
  return shown && moment ? (
    <Beside moment={moment} line={line}>
      {children}
    </Beside>
  ) : (
    children
  )
}

function Beside({ moment, line, children }: { moment: Moment; line?: 'above' | 'under'; children: ReactNode }) {
  const t = useT()
  const [said, say] = useState<Said>()
  const c = useCode()
  const words = line && (
    <p className="buddy-line" data-testid="buddy-line">
      {said && t(...said)}
    </p>
  )
  return (
    <div className="with-buddy">
      <div className="buddy-beside">
        {line === 'above' && words}
        {children}
        {line === 'under' && words}
      </div>
      <div className="buddy-place">{c && <c.Buddy moment={moment} say={say} />}</div>
    </div>
  )
}

/** 「熱鬧」: a tiny one beside 「答對了」, after the answer. */
export function Reaction({ outcome, children }: { outcome: Outcome; children: ReactNode }) {
  return useBuddy((s) => buddyShown(s) && s.lively) ? <TinyPlace outcome={outcome}>{children}</TinyPlace> : children
}
function TinyPlace({ outcome, children }: { outcome: Outcome; children: ReactNode }) {
  const c = useCode()
  return (
    <div className="with-reaction">
      {children}
      <div className="buddy-place buddy-tiny">{c && <c.Buddy moment={{ at: 'answer', outcome }} />}</div>
    </div>
  )
}

/** The way to the sticker book, only while the buddy is on. */
export function StickersLink() {
  const t = useT()
  const on = useBuddy((s) => s.on)
  return on ? (
    <Link to="/stickers" className="home-all" data-testid="stickers-link">
      {t('buddy.stickers')}
      <ChevronRight />
    </Link>
  ) : null
}
