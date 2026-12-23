import { useEffect, type CSSProperties, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useLang, useT, type Key } from '../i18n/index.ts'
import { downloadExport } from '../lib/backup.ts'
import { saveOpenedLevel } from '../lib/offline.ts'
import { applyUpdate, useUpdateAvailable } from '../lib/pwa.ts'
import { stopSpeaking } from '../lib/speech.ts'
import { dayKey, dayNumber, dueIds } from '../lib/srs.ts'
import { pickProgress, useProgress } from '../store/progress.ts'
import { useStorageStatus } from '../store/safeStorage.ts'
import { pickSettings, useSettings } from '../store/settings.ts'
import { toggleRail, toggleSide, useLayout } from '../store/layout.ts'
import { BookIcon, HomeIcon, InfoIcon, MistakeIcon, ReviewIcon, SearchIcon, SettingsIcon } from './icons.tsx'
import { ErrorBoundary } from './ErrorBoundary.tsx'
import { KnownKanjiSync } from './knownKanji.ts'
import { LanguagePicker } from './LanguagePicker.tsx'
import { DESKTOP, ShellSlots, SideColumn, WIDE, useBracketKey, useFocus, useMinWidth, useShell, useSlotElement } from './Shell.tsx'
import { DayRail, levelInAddress, PathSidebar } from './ShellDefaults.tsx'

function useApplyTheme() {
  const theme = useSettings((s) => s.theme)
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches)
      document.documentElement.classList.toggle('dark', dark)
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#16181c' : '#fbfbf9')
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])
}

/** Width of the header and the page: the phone column, wider on a tablet, room for the sidebar and rail on a computer. */
const WIDTH = 'max-w-3xl md:max-w-4xl lg:max-w-[80rem] wide:max-w-[96rem]'

/** Home, the path, lessons and word pages stand alone on every screen: one column of at most 60rem, no sidebar and no rail. */
const PLAIN = /^\/$|^\/(path|grammar|kanji|word)\/|^\/level\/[^/]+\/(vocab|grammar|kanji|conjugation)\//

/** Width of a collapsed sidebar or rail: one button. */
const STRIP = '2.25rem'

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
  const { sideCollapsed, railCollapsed } = useLayout()
  const plain = PLAIN.test(location.pathname)
  useBracketKey(desktop && !focus && !plain && chosen !== null, toggleSide)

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

  // The first page of a level saves the whole level for offline use (N5 comes with the app).
  useEffect(() => {
    const level = levelInAddress(location.pathname, location.search)
    if (level) saveOpenedLevel(level)
  }, [location.pathname, location.search])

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
        className={`${inline ? 'ml-1 inline-block align-text-top' : 'absolute -right-2.5 -top-1.5'} min-w-4.5 rounded-full bg-act px-1 text-center text-[10px] font-bold leading-4.5 text-on-act`}
      >
        {n > 99 ? '99+' : n}
      </span>
    ) : null

  return (
    <div lang={lang} className="flex min-h-dvh flex-col">
      {/* Opaque and as wide as the page, so text scrolling underneath never shows through. */}
      <header inert={chosen === null} hidden={focus} className="sticky top-0 z-30 border-b border-line bg-paper">
        <div className={`mx-auto flex h-14 items-center gap-2 px-4 ${WIDTH}`}>
          <Link to="/" className="flex min-h-11 items-center gap-2 font-bold">
            <span lang="ja" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm bg-act text-base text-on-act">
              あ
            </span>
            {/* On a tablet the menu needs the room. */}
            <span className="whitespace-nowrap sm:sr-only lg:not-sr-only">{t('app.name')}</span>
          </Link>
          <nav className="ml-auto hidden items-center sm:flex md:gap-1" aria-label={t('nav.main')}>
            {items.map((it) => (
              <NavLink
                key={it.to}
                to={it.to}
                end={it.end}
                className={({ isActive }) =>
                  `inline-flex min-h-11 items-center whitespace-nowrap rounded-sm px-1.5 text-[13px] font-medium md:px-3 md:text-sm ${
                    isActive
                      ? 'bg-wash text-act'
                      : 'text-soft hover:bg-wash'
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
            className="ml-auto inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-sm text-soft hover:bg-wash sm:ml-1"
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
            className="inline-flex h-11 min-w-12 shrink-0 items-center justify-center whitespace-nowrap rounded-sm border border-edge px-3 text-sm font-semibold text-ink hover:bg-wash"
          >
            {lang === 'en' ? <span lang="zh-Hant">{t('lang.zh-Hant.short')}</span> : <span lang="en">{t('lang.en.short')}</span>}
          </button>
        </div>
      </header>

      {updateAvailable && (
        // A bar as wide as the page that stays under the header on every page until the learner updates:
        // the small floating message it replaces was easy to miss, and the old version stayed in use.
        <div role="status" data-testid="update-available" className="sticky top-14 z-20 bg-act text-on-act">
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
              className="inline-flex min-h-11 shrink-0 items-center rounded-sm bg-on-act px-4 font-semibold text-act hover:bg-wash"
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
          className="flex flex-wrap items-center gap-3 border-b border-line bg-shade px-4 py-3 text-sm text-ink"
        >
          <p className="min-w-0 flex-1">{t('storage.warning')}</p>
          <button
            type="button"
            data-testid="storage-export"
            onClick={() => downloadExport(pickProgress(useProgress.getState()), pickSettings(useSettings.getState()), dayKey())}
            className="inline-flex min-h-11 shrink-0 items-center rounded-sm bg-act px-4 font-semibold text-on-act hover:bg-act-strong"
          >
            {t('storage.export')}
          </button>
        </div>
      )}

      {/*
        Phone: one column. Tablet (768 px): a wider column. Computer (1024 px): a sticky sidebar beside the
        page. Wide (1440 px): a rail on the right as well. A collapsed column is a strip, and the page takes the
        room. Focus mode: the page alone, centred.
      */}
      <div
        className={`mx-auto w-full flex-1 px-4 ${
          focus
            ? 'max-w-3xl lg:max-w-[64rem]'
            : plain
              ? 'max-w-3xl lg:max-w-[62rem]'
              : `${WIDTH} lg:grid lg:grid-cols-[var(--side,15rem)_minmax(0,1fr)] lg:gap-8 wide:grid-cols-[var(--side,16rem)_minmax(0,1fr)_var(--rail,18rem)]`
        }`}
        style={{ ...(sideCollapsed && { '--side': STRIP }), ...(railCollapsed && { '--rail': STRIP }) } as CSSProperties}
      >
        <ShellSlots.Provider value={{ side, rail }}>
          {!focus && !plain && (
            <SideColumn side="left" label={t('shell.sections')} collapsed={sideCollapsed} onToggle={toggleSide} inert={chosen === null} className="hidden lg:block">
              <div ref={setSide} className="grid gap-4 empty:hidden" />
              {desktop && !ownSide && !sideCollapsed && <PathSidebar />}
            </SideColumn>
          )}
          <main inert={chosen === null} className={`min-w-0 ${focus ? '' : 'pt-5 pb-28 sm:pb-10'}`}>
            <ErrorBoundary key={location.pathname}>
              <Outlet />
            </ErrorBoundary>
          </main>
          {!focus && !plain && (
            <SideColumn side="right" label={t('shell.related')} collapsed={railCollapsed} onToggle={toggleRail} inert={chosen === null} className="hidden wide:block">
              <div ref={setRail} className="grid gap-4 empty:hidden" />
              {wide && !ownRail && !railCollapsed && <DayRail />}
            </SideColumn>
          )}
        </ShellSlots.Provider>
      </div>

      <nav
        inert={chosen === null}
        hidden={focus}
        aria-label={t('nav.main')}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] sm:hidden"
      >
        <div className="mx-auto flex max-w-3xl">
          {items.map((it) => (
            <NavLink
              key={it.to}
              to={it.to}
              end={it.end}
              className={({ isActive }) =>
                `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  isActive ? 'text-act' : 'text-soft'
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
