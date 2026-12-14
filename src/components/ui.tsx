import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useT } from '../i18n/index.ts'
import { speak, useJapaneseVoice } from '../lib/speech.ts'
import { ChevronLeft, SpeakerIcon } from './icons.tsx'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

/**
 * For a control filled with a strong colour and white text: the second-language line of a Loc
 * inside it (grey by default, nearly invisible on indigo) becomes white at 80 %. A disabled
 * control has a light grey fill, so it keeps the default grey.
 */
export const ON_FILL = '[&:not(:disabled)_.loc-other]:text-white/80'

const VARIANTS: Record<Variant, string> = {
  primary: `bg-indigo-600 text-white hover:bg-indigo-700 active:bg-indigo-800 disabled:bg-slate-200 disabled:text-slate-600 dark:disabled:bg-slate-700 dark:disabled:text-slate-300 ${ON_FILL}`,
  secondary:
    'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 disabled:opacity-50',
  ghost: 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-800 disabled:opacity-50',
  danger: 'border border-red-300 bg-white text-red-700 hover:bg-red-50 dark:border-red-500/50 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950',
}

export const btn = (variant: Variant = 'primary', extra = '') =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-base font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${VARIANTS[variant]} ${extra}`

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" {...props} className={btn(variant, className)} />
}

export function Card({ children, className = '', 'data-testid': testid }: { children: ReactNode; className?: string; 'data-testid'?: string }) {
  return (
    <div className={`rounded-2xl surface p-4 ${className}`} data-testid={testid}>
      {children}
    </div>
  )
}

export function ProgressBar({ value, max, className = '', label }: { value: number; max: number; className?: string; label?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0
  return (
    <div
      className={`h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700 ${className}`}
      role="progressbar"
      aria-label={label ?? `${value} / ${max}`}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
    >
      <div className="h-full rounded-full bg-indigo-500 transition-[width] duration-300" style={{ width: `${pct}%` }} />
    </div>
  )
}

export function Chip({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300 ${className}`}>
      {children}
    </span>
  )
}

export function PageHeader({ title, back, right }: { title: ReactNode; back?: string; right?: ReactNode }) {
  const t = useT()
  const heading = useRef<HTMLHeadingElement>(null)
  // The tab title follows the page heading (WCAG 2.4.2).
  useEffect(() => {
    const text = heading.current?.textContent?.trim()
    if (text) document.title = `${text} · ${t('app.name')}`
  })
  // A new page puts the keyboard and screen-reader position on its heading, unless a field in the page already has focus.
  useEffect(() => {
    const active = document.activeElement
    if (active && active !== document.body && active.closest('main')) return
    heading.current?.focus({ preventScroll: true })
  }, [])
  return (
    <div className="mb-4 flex items-center gap-2">
      {back && (
        <Link
          to={back}
          aria-label={t('common.back')}
          className="-ml-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <ChevronLeft />
        </Link>
      )}
      <h1 ref={heading} tabIndex={-1} className="min-w-0 flex-1 text-xl font-bold leading-tight outline-none sm:text-2xl">
        {title}
      </h1>
      {right}
    </div>
  )
}

export function Spinner() {
  const t = useT()
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-slate-600" role="status">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-indigo-500" />
      {t('common.loading')}
    </div>
  )
}

/** Speaks Japanese text. Renders nothing when the device has no Japanese voice. */
export function SpeakButton({ text, className = '', size = 'md' }: { text: string; className?: string; size?: 'md' | 'lg' }) {
  const t = useT()
  const available = useJapaneseVoice()
  if (!available) return null
  return (
    <button
      type="button"
      aria-label={t('common.listen')}
      title={t('common.listen')}
      onClick={(e) => {
        e.stopPropagation()
        e.preventDefault()
        speak(text)
      }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full text-indigo-600 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-950 ${
        size === 'lg' ? 'h-14 w-14 bg-indigo-50 text-2xl dark:bg-indigo-950' : 'h-11 w-11'
      } ${className}`}
    >
      <SpeakerIcon />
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
      className="group relative inline-flex h-11 w-14 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
    >
      <span className={`relative block h-7 w-12 rounded-full transition-colors ${checked ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-600'}`}>
        <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-[left] ${checked ? 'left-[22px]' : 'left-0.5'}`} />
      </span>
    </button>
  )
}

export function Segmented<V extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: V
  options: { value: V; label: string; lang?: string }[]
  onChange: (v: V) => void
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap rounded-xl bg-slate-200 p-1 dark:bg-slate-800">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          lang={o.lang}
          onClick={() => onChange(o.value)}
          className={`min-h-11 min-w-11 whitespace-nowrap rounded-lg px-2.5 text-sm font-medium sm:px-3 ${
            o.value === value
              ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-950 dark:text-indigo-300'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
