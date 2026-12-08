import { useEffect, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useLang, useT, type Key } from '../i18n/index.ts'
import { downloadExport } from '../lib/backup.ts'
import { applyUpdate, useUpdateAvailable } from '../lib/pwa.ts'
import { stopSpeaking } from '../lib/speech.ts'
import { dayKey, dayNumber, dueIds } from '../lib/srs.ts'
import { pickProgress, useProgress } from '../store/progress.ts'
import { useStorageStatus } from '../store/safeStorage.ts'
import { pickSettings, useSettings } from '../store/settings.ts'
import { BookIcon, HomeIcon, InfoIcon, MistakeIcon, ReviewIcon, SearchIcon, SettingsIcon } from './icons.tsx'
import { ErrorBoundary } from './ErrorBoundary.tsx'
import { KnownKanjiSync } from './knownKanji.ts'
import { LanguagePicker } from './LanguagePicker.tsx'
import { DESKTOP, ShellSlots, WIDE, useFocus, useMinWidth, useShell, useSlotElement } from './Shell.tsx'
import { DayRail, PathSidebar } from './ShellDefaults.tsx'

function useApplyTheme() {
  const theme = useSettings((s) => s.theme)
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches)
      document.documentElement.classList.toggle('dark', dark)
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#020617' : '#4338ca')
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])
}

/** Width of the header and the page: the phone column, wider on a tablet, room for the sidebar and rail on a computer. */
const WIDTH = 'max-w-3xl md:max-w-4xl lg:max-w-[80rem] wide:max-w-[96rem]'

interface NavItem {
  to: string
  key: Key
  icon: ReactNode
  badge?: number
  end?: boolean
}

export function Layout() {
  useApplyTheme()
  const t = useT()
  const lang = useLang()
  const chosen = useSettings((s) => s.lang)
  const setSettings = useSettings((s) => s.set)
  const cards = useProgress((s) => s.cards)
  const mistakes = useProgress((s) => s.mistakes)
  const location = useLocation()
  const updateAvailable = useUpdateAvailable()
  const storageFailing = useStorageStatus((s) => s.failing)
  // Practice and tests: no navigation, sidebar or rail (Shell.tsx).
  const focus = useFocus()
  const ownSide = useShell((s) => s.side > 0)
  const ownRail = useShell((s) => s.rail > 0)
  const desktop = useMinWidth(DESKTOP)
  const wide = useMinWidth(WIDE)
  const [side, setSide] = useSlotElement()
  const [rail, setRail] = useSlotElement()

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  // The tab title names the page (the page's own heading sets it, see PageHeader); the home page and
  // pages without a heading carry the site name.
  useEffect(() => {
    const heading = location.pathname === '/' ? null : document.querySelector('main h1')?.textContent
    document.title = heading ? `${heading} · ${t('app.name')}` : `${t('app.name')} · ${t('app.range')}`
  }, [location.pathname, t])

  useEffect(() => {
    // 'instant': the page-wide smooth scrolling would be cut short while the new page loads.
    window.scrollTo({ top: 0, behavior: 'instant' })
    // A word read aloud does not keep playing on the next page.
    return stopSpeaking
  }, [location.pathname])

  const due = dueIds(cards, dayNumber()).length
  const items: NavItem[] = [
    { to: '/', key: 'nav.home', icon: <HomeIcon />, end: true },
    { to: '/review', key: 'nav.review', icon: <ReviewIcon />, badge: due },
    { to: '/mistakes', key: 'nav.mistakes', icon: <MistakeIcon />, badge: Object.keys(mistakes).length },
    { to: '/learn', key: 'nav.learn', icon: <BookIcon /> },
    { to: '/search', key: 'nav.search', icon: <SearchIcon /> },
    { to: '/settings', key: 'nav.settings', icon: <SettingsIcon /> },
  ]

  // Bottom nav: on the icon's corner. Header nav: an inline pill after the label, so it never covers the text.
  const badge = (n?: number, inline = false) =>
    n ? (
      <span
        className={`${inline ? 'ml-1 inline-block align-text-top' : 'absolute -right-2.5 -top-1.5'} min-w-4.5 rounded-full bg-rose-700 px-1 text-center text-[10px] font-bold leading-4.5 text-white`}
      >
        {n > 99 ? '99+' : n}
      </span>
    ) : null

  return (
    <div lang={lang} className="flex min-h-dvh flex-col">
      {/* Opaque and as wide as the page, so text scrolling underneath never shows through. */}
      <header inert={chosen === null} hidden={focus} className="sticky top-0 z-30 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <div className={`mx-auto flex h-14 items-center gap-2 px-4 ${WIDTH}`}>
          <Link to="/" className="flex min-h-11 items-center gap-2 font-bold">
            <span lang="ja" className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-base text-white">
              あ
            </span>
            <span>{t('app.name')}</span>
          </Link>
          <nav className="ml-auto hidden items-center gap-1 sm:flex" aria-label={t('nav.main')}>
            {items.map((it) => (
              <NavLink
                key={it.to}
                to={it.to}
                end={it.end}
                className={({ isActive }) =>
                  `inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`
                }
              >
                <span>
                  {t(it.key)}
                  {badge(it.badge, true)}
                </span>
              </NavLink>
            ))}
          </nav>
          <Link
            to="/about"
            aria-label={t('nav.about')}
            title={t('nav.about')}
            className="ml-auto inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 sm:ml-1 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <InfoIcon />
          </Link>
          <button
            type="button"
            onClick={() => setSettings({ lang: lang === 'en' ? 'zh-Hant' : 'en' })}
            // The name starts with the visible text, so voice control ("click EN") finds it.
            aria-label={`${lang === 'en' ? t('lang.zh-Hant.short') : t('lang.en.short')} · ${t('nav.switchLanguage')}`}
            title={t('nav.switchLanguage')}
            data-testid="lang-toggle"
            className="inline-flex h-11 min-w-12 items-center justify-center rounded-full border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {lang === 'en' ? <span lang="zh-Hant">{t('lang.zh-Hant.short')}</span> : <span lang="en">{t('lang.en.short')}</span>}
          </button>
        </div>
      </header>

      {updateAvailable && (
        // A bar as wide as the page that stays under the header on every page until the learner updates:
        // the small floating message it replaces was easy to miss, and the old version stayed in use.
        <div role="status" data-testid="update-available" className="sticky top-14 z-20 bg-indigo-700 text-white shadow-md">
          <div className={`mx-auto flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 text-sm ${WIDTH}`}>
            <p className="min-w-0 flex-1 basis-56">
              <strong className="font-semibold">{t('update.title')}</strong>
              {lang === 'en' ? ' ' : ''}
              {t('update.available')}
            </p>
            <button
              type="button"
              onClick={applyUpdate}
              data-testid="update-apply"
              className="inline-flex min-h-11 shrink-0 items-center rounded-xl bg-white px-4 font-semibold text-indigo-800 hover:bg-indigo-50"
            >
              {t('update.apply')}
            </button>
          </div>
        </div>
      )}

      {storageFailing && (
        // In the page flow (not fixed), below the update bar.
        <div
          role="alert"
          data-testid="storage-warning"
          className="flex flex-wrap items-center gap-3 border-b border-amber-300 bg-amber-100 px-4 py-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"
        >
          <p className="min-w-0 flex-1">{t('storage.warning')}</p>
          <button
            type="button"
            data-testid="storage-export"
            onClick={() => downloadExport(pickProgress(useProgress.getState()), pickSettings(useSettings.getState()), dayKey())}
            className="inline-flex min-h-11 shrink-0 items-center rounded-xl bg-amber-700 px-4 font-semibold text-white hover:bg-amber-800"
          >
            {t('storage.export')}
          </button>
        </div>
      )}

      {/*
        Phone: one column. Tablet (768 px): a wider column. Computer (1024 px): a sticky sidebar beside the
        page. Wide (1440 px): a rail on the right as well. Focus mode: the page alone, centred.
      */}
      <div
        className={`mx-auto w-full flex-1 px-4 ${
          focus ? 'max-w-3xl lg:max-w-5xl' : `${WIDTH} lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-8 wide:grid-cols-[16rem_minmax(0,1fr)_18rem]`
        }`}
      >
        <ShellSlots.Provider value={{ side, rail }}>
          {!focus && (
            <aside inert={chosen === null} aria-label={t('shell.sections')} className="hidden lg:block">
              <div className="sticky top-20 mt-5 grid max-h-[calc(100dvh-6rem)] gap-4 overflow-y-auto pb-6">
                <div ref={setSide} className="grid gap-4 empty:hidden" />
                {desktop && !ownSide && <PathSidebar />}
              </div>
            </aside>
          )}
          <main inert={chosen === null} className={`min-w-0 pt-5 ${focus ? 'pb-10' : 'pb-28 sm:pb-10'}`}>
            <ErrorBoundary key={location.pathname}>
              <Outlet />
            </ErrorBoundary>
          </main>
          {!focus && (
            <aside inert={chosen === null} aria-label={t('shell.related')} className="hidden wide:block">
              <div className="sticky top-20 mt-5 grid max-h-[calc(100dvh-6rem)] gap-4 overflow-y-auto pb-6">
                <div ref={setRail} className="grid gap-4 empty:hidden" />
                {wide && !ownRail && <DayRail />}
              </div>
            </aside>
          )}
        </ShellSlots.Provider>
      </div>

      <nav
        inert={chosen === null}
        hidden={focus}
        aria-label={t('nav.main')}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden dark:border-slate-800 dark:bg-slate-950/95"
      >
        <div className="mx-auto flex max-w-3xl">
          {items.map((it) => (
            <NavLink
              key={it.to}
              to={it.to}
              end={it.end}
              className={({ isActive }) =>
                `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-600 dark:text-slate-400'
                }`
              }
            >
              <span className="relative text-lg">
                {it.icon}
                {badge(it.badge)}
              </span>
              {t(it.key)}
            </NavLink>
          ))}
        </div>
      </nav>

      <KnownKanjiSync />
      {chosen === null && <LanguagePicker />}
    </div>
  )
}
