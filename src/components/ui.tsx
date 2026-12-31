import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useT } from '../i18n/index.ts'
import { stripFurigana } from '../lib/furigana.ts'
import { retrying } from '../lib/loadFile.ts'
import { speak, useJapaneseVoice } from '../lib/speech.ts'
import { WithBuddy, type Moment } from './Buddy.tsx'
import { useDialogFocus } from './dialog.ts'
import { CheckIcon, ChevronLeft, ChevronRight, CrossIcon, DotsIcon, MutedIcon, SpeakerIcon } from './icons.tsx'
import { useFocus } from './Shell.tsx'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

/**
 * For a control filled with a strong colour and white text: the second-language line of a Loc
 * inside it (grey by default, nearly invisible on the accent) takes the button's text colour at 85 %. A
 * disabled control has a light fill, so it keeps the default grey.
 */
export const ON_FILL = '[&:not(:disabled)_.loc-other]:text-on-act/85'

const VARIANTS: Record<Variant, string> = {
  primary: `bg-act text-on-act hover:bg-act-strong disabled:bg-shade disabled:text-soft ${ON_FILL}`,
  secondary:
    'border border-edge bg-sheet text-ink enabled:hover:bg-wash [a&]:hover:bg-wash disabled:border-line disabled:text-soft',
  ghost: 'text-soft enabled:hover:text-ink enabled:hover:underline [a&]:hover:text-ink [a&]:hover:underline',
  danger: 'border border-bad bg-sheet text-bad hover:bg-bad-wash',
}

export const btn = (variant: Variant = 'primary', extra = '') =>
  `inline-flex min-h-12 items-center justify-center gap-2 rounded-sm px-5 py-2 text-center text-base font-semibold ${VARIANTS[variant]} ${extra}`

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ComponentProps<'button'> & { variant?: Variant }) {
  return <button type="button" {...props} className={btn(variant, className)} />
}

export function ProgressBar({ value, max, className = '', label }: { value: number; max: number; className?: string; label?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0
  return (
    <div
      className={`h-1.5 w-full overflow-hidden bg-line ${className}`}
      role="progressbar"
      aria-label={label ?? `${value} / ${max}`}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
    >
      <div className="h-full bg-act transition-[width]" style={{ width: `${pct}%` }} />
    </div>
  )
}

export function Chip({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center rounded-sm bg-shade px-2 py-0.5 text-xs text-soft ${className}`}>
      {children}
    </span>
  )
}

export function PageHeader({
  title,
  name,
  width,
  back,
  right,
}: {
  title: ReactNode
  /** The title in plain text, when it is drawn in squares. */
  name?: string
  /** How wide such a title is, so that on a wider screen `right` stands beside it and not at the far edge. */
  width?: string
  back?: string
  right?: ReactNode
}) {
  const t = useT()
  const heading = useRef<HTMLHeadingElement>(null)
  // The tab title follows the page heading (WCAG 2.4.2).
  useEffect(() => {
    const text = name ?? heading.current?.textContent?.trim()
    if (text) document.title = `${text} · ${t('app.name')}`
  })
  // A new page puts the keyboard and screen-reader position on its heading, unless a field in the page already has focus.
  useEffect(() => {
    const active = document.activeElement
    if (active && active !== document.body && active.closest('main')) return
    heading.current?.focus({ preventScroll: true })
  }, [])
  // While a practice session or a test runs, the question has the screen to itself: the heading stays for screen readers.
  const focus = useFocus()
  return (
    <div className={focus ? 'sr-only' : 'mb-6 flex items-center gap-2'}>
      {back && !focus && (
        <Link
          to={back}
          aria-label={t('common.back')}
          className="-ml-3 inline-flex h-11 w-11 shrink-0 items-center justify-center text-soft hover:text-ink"
        >
          <ChevronLeft />
        </Link>
      )}
      <h1
        ref={heading}
        tabIndex={-1}
        className={`min-w-0 flex-1 text-title font-bold outline-none ${width ? 'sm:grow-0 sm:basis-(--w)' : ''}`}
        style={width ? ({ '--w': width } as CSSProperties) : undefined}
      >
        {title}
      </h1>
      {!focus && right}
    </div>
  )
}

export function Spinner() {
  const t = useT()
  // A file did not come and is asked for again (lib/loadFile.ts): the wait has a reason.
  const again = useSyncExternalStore(retrying.subscribe, retrying.now)
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-soft" role="status">
      <span className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-line border-t-act" />
      {t(again ? 'common.retrying' : 'common.loading')}
    </div>
  )
}

/**
 * Reads Japanese text aloud. `recorded` is false for a form made up on the spot: it needs a voice on the device, and
 * without one there is no button.
 */
export function SpeakButton({ text, recorded = true, className = '', size = 'md', onSilent }: { text: string; recorded?: boolean; className?: string; size?: 'md' | 'lg'; onSilent?: () => void }) {
  const t = useT()
  const hasVoice = useJapaneseVoice()
  // No network, no voice, and not heard before.
  const [silent, setSilent] = useState(false)
  if (!recorded && !hasVoice) return null
  const label = t(silent ? 'listen.noVoice' : 'common.listen')
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation()
        e.preventDefault()
        setSilent(false)
        speak(text, {
          recorded,
          onSilent: () => {
            setSilent(true)
            onSilent?.()
          },
        })
      }}
      className={`inline-flex shrink-0 items-center justify-center rounded-sm text-act hover:bg-wash ${
        size === 'lg' ? 'h-20 w-20 border border-edge bg-sheet text-4xl' : 'h-11 w-11 text-xl'
      } ${className}`}
    >
      {silent ? <MutedIcon /> : <SpeakerIcon />}
    </button>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      // The hit area is 44 px high; the drawn track inside it is smaller.
      className="group relative inline-flex h-11 w-14 shrink-0 items-center justify-center rounded-full"
    >
      <span className={`relative block h-7 w-12 rounded-full transition-colors ${checked ? 'bg-act' : 'bg-edge'}`}>
        <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-sheet transition-[left] ${checked ? 'left-[22px]' : 'left-0.5'}`} />
      </span>
    </button>
  )
}

export function Segmented<V extends string>({
  value,
  options,
  onChange,
  label,
  even = false,
  fill = false,
}: {
  value: V
  options: { value: V; label: string; lang?: string }[]
  onChange: (v: V) => void
  label: string
  /** Eight choices do not fit beside each other on a phone: two rows of four there, not a full row and a stray one. */
  even?: boolean
  /** The tabs of a page: on a phone they share the whole width, so five English names stay on one line. */
  fill?: boolean
}) {
  return (
    <div role="radiogroup" aria-label={label} className={`${even ? 'grid w-full grid-cols-4 sm:inline-flex sm:w-auto' : fill ? 'flex w-full flex-wrap sm:inline-flex sm:w-auto' : 'inline-flex flex-wrap'} border border-edge bg-sheet`}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          lang={o.lang}
          onClick={() => onChange(o.value)}
          className={`min-h-11 min-w-11 ${even ? 'px-1 leading-tight sm:whitespace-nowrap sm:px-3' : fill ? 'flex-auto whitespace-nowrap px-0.5 text-xs min-[380px]:text-[0.9375rem] sm:flex-none sm:px-3 sm:text-base' : 'whitespace-nowrap px-3'} ${
            o.value === value ? 'bg-act font-semibold text-on-act' : 'text-soft hover:bg-wash hover:text-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Actions that are seldom needed, behind a button with three dots. Esc, a press elsewhere or a chosen action closes it. */
export function Menu({ label, describedBy, testid, children }: { label: string; describedBy?: string; testid?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (e: Event) => !box.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])
  const close = () => {
    setOpen(false)
    button.current?.focus()
  }
  return (
    <div
      ref={box}
      className="menu"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return
        e.stopPropagation()
        close()
      }}
    >
      <button ref={button} type="button" aria-expanded={open} aria-label={label} aria-describedby={describedBy} data-testid={testid} onClick={() => setOpen(!open)} className="menu-button">
        <DotsIcon />
      </button>
      {open && (
        <div className="menu-list" onClick={close}>
          {children}
        </div>
      )}
    </div>
  )
}

/** A row of a list that opens a page: its text, a quiet line under it, then what is known about it (progress, a badge). */
export function ListRow({ to, children, sub, right, className = '', ...rest }: { to: string; children: ReactNode; sub?: ReactNode; right?: ReactNode; className?: string; 'data-testid'?: string }) {
  return (
    <Link to={to} className={`list-row flex min-h-14 gap-3 border-b border-line py-3 hover:bg-wash ${className}`} {...rest}>
      <span className="min-w-0 flex-1">
        {children}
        {sub && <span className="block text-xs text-soft">{sub}</span>}
      </span>
      {right}
      <ChevronRight className="shrink-0 text-soft" />
    </Link>
  )
}

/** A part of a page: its title over a line of its own. */
export function Part({ title, about, children, className = '', ...rest }: { title: ReactNode; about?: ReactNode; children?: ReactNode; className?: string; id?: string; 'data-testid'?: string }) {
  return (
    <section className={`page-part ${className}`} {...rest}>
      <h2>{title}</h2>
      {about && <p className="measure mb-3 text-soft">{about}</p>}
      {children}
    </section>
  )
}

/** A finished step or lesson, in the margin of its row. */
export function DoneMark() {
  const t = useT()
  return (
    <span className="shrink-0 text-act">
      <CheckIcon />
      <span className="sr-only">{t('common.done')}</span>
    </span>
  )
}

/** One row that opens: what is in it, and what is chosen there. */
export function Fold({ title, note, open, testid, children }: { title: ReactNode; note?: ReactNode; open?: boolean; testid?: string; children: ReactNode }) {
  // `open` is how it starts; after that it is the learner's.
  const [shown, setShown] = useState(!!open)
  return (
    <details className="fold" open={shown} onToggle={(e) => setShown(e.currentTarget.open)} data-testid={testid}>
      <summary>
        <span className="fold-head">
          <span className="fold-title">{title}</span>
          {note && <span className="fold-note">{note}</span>}
        </span>
      </summary>
      <div className="fold-body">{children}</div>
    </details>
  )
}

/** How a test or a quiz went: the number first, then what it means, then one clear next step (the first action). */
export function Result({
  title,
  value,
  of,
  note,
  actions,
  children,
  valueProps,
  noteProps,
  buddy,
}: {
  title: ReactNode
  /** None when too little was answered to say (lib/path.ts). */
  value?: ReactNode
  /** The most it can be, when it is not a percentage. */
  of?: ReactNode
  note?: ReactNode
  actions: ReactNode
  children?: ReactNode
  valueProps?: Record<`data-${string}`, string | number | undefined>
  noteProps?: Record<`data-${string}`, string | number | undefined>
  /** For the study buddy, when it is on: how it went. */
  buddy?: Omit<Extract<Moment, { at: 'result' }>, 'at'>
}) {
  return (
    <section>
      <WithBuddy moment={buddy && { at: 'result', ...buddy }} line="under">
        <h2 className="text-title font-bold">{title}</h2>
        {value !== undefined && (
          <p className="mt-3 text-6xl font-bold leading-tight tabular-nums" {...valueProps}>
            {value}
            {of !== undefined && <span className="text-2xl font-normal text-soft"> / {of}</span>}
          </p>
        )}
      </WithBuddy>
      {note && (
        <p className="mt-1 text-lg text-soft" {...noteProps}>
          {note}
        </p>
      )}
      {children}
      <div className="actions">{actions}</div>
    </section>
  )
}

/**
 * A page with little on it: on a computer one column in the middle, the heading and the links at its end included
 * (styles/pages.css). `on`: whether it is one now. Not while a question or a test has the screen to itself.
 */
export function ShortPage({ on = true, children, ...rest }: { on?: boolean; children: ReactNode; 'data-testid'?: string; 'data-phase'?: string }) {
  const focus = useFocus()
  return (
    <div className={on && !focus ? 'short-page' : undefined} {...rest}>
      {children}
    </div>
  )
}

/** Nothing to show here: why, and what to do instead. `asleep`: everything is done, and the study buddy, when it is on, sleeps there. */
export function EmptyState({ children, action, asleep = false, ...rest }: { children: ReactNode; action?: ReactNode; asleep?: boolean; 'data-testid'?: string }) {
  return (
    <div className="grid justify-items-start gap-4 border-y border-line py-10" {...rest}>
      <WithBuddy moment={asleep ? { at: 'empty' } : undefined}>
        <div className="measure text-soft">{children}</div>
      </WithBuddy>
      {action}
    </div>
  )
}

interface DialogProps {
  onClose: () => void
  title: string
  /** What the heading shows, when it is more than the plain title. */
  heading?: ReactNode
  children: ReactNode
  testid?: string
}
/** A dialog over the page (the browser's own: focus stays inside, Esc closes it). */
export function Dialog({ open, ...props }: DialogProps & { open: boolean }) {
  return open ? <OpenDialog {...props} /> : null
}
function OpenDialog({ onClose, title, heading, children, testid }: DialogProps) {
  const t = useT()
  const ref = useRef<HTMLDialogElement>(null)
  // Remembers where the learner was before the dialog takes the focus, keeps Tab inside, and leads back afterwards.
  useDialogFocus(ref)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (!d.open) d.showModal()
    // The dialog itself, so that its name is read out first.
    d.focus()
  }, [])
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-label={title}
      data-testid={testid}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="m-0 mt-auto max-h-[85dvh] w-full max-w-none overflow-y-auto border border-line bg-paper p-4 text-ink outline-none backdrop:bg-black/45 sm:m-auto sm:max-w-2xl sm:p-6"
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-title font-bold">{heading ?? title}</h2>
        <button type="button" onClick={onClose} aria-label={t('common.close')} className="-mr-2 inline-flex h-11 w-11 items-center justify-center text-soft hover:text-ink">
          <CrossIcon />
        </button>
      </div>
      {children}
    </dialog>
  )
}

/** Something that may be wider than the screen: it scrolls sideways, and fades out at the side where there is more of it. */
export function SideScroll({ label, children }: { label: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState('')
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    // (A pixel of room: the widths are rounded.)
    const look = () => setMore([el.scrollLeft > 1 && 'before', el.scrollLeft + el.clientWidth < el.scrollWidth - 1 && 'after'].filter(Boolean).join(' '))
    look()
    el.addEventListener('scroll', look, { passive: true })
    const size = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(look)
    size?.observe(el)
    if (el.firstElementChild) size?.observe(el.firstElementChild)
    return () => {
      el.removeEventListener('scroll', look)
      size?.disconnect()
    }
  }, [])
  return (
    <div className="side-scroll" data-more={more}>
      {/* (The name of a table is made from its headings, which carry furigana: a screen reader reads the word alone.) */}
      <div ref={box} className="overflow-x-auto" tabIndex={0} role="region" aria-label={stripFurigana(label)}>
        {children}
      </div>
    </div>
  )
}
