import { useCallback, useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { goneIds, parseTopicParam } from '../data/index.ts'
import { useLang, useT, type Key } from '../i18n/index.ts'
import { downloadExport } from '../lib/backup.ts'
import { saveOpenedLevel } from '../lib/offline.ts'
import { applyUpdate, useUpdateAvailable } from '../lib/pwa.ts'
import { stopSpeaking } from '../lib/speech.ts'
import { asked, dayKey, dayNumber, dueIds } from '../lib/srs.ts'
import { pickProgress, useProgress } from '../store/progress.ts'
import { useStorageStatus } from '../store/safeStorage.ts'
import { pickSettings, useSettings } from '../store/settings.ts'
import { levelInAddress } from '../lib/pageLevel.ts'
import { toggleSide, useLayout } from '../store/layout.ts'
import { BookIcon, HomeIcon, InfoIcon, MistakeIcon, ReviewIcon, SearchIcon, SettingsIcon } from './icons.tsx'
import { ErrorBoundary } from './ErrorBoundary.tsx'
import { KnownKanjiSync } from './knownKanji.ts'
import { LanguagePicker } from './LanguagePicker.tsx'
import { DESKTOP, SideColumn, SideSlots, keepPlace, useBracketKey, useFocus, useMinWidth, useSlotElement } from './Shell.tsx'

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

/** Width of the header, and of a page with its contents beside it. */
const WIDTH = 'max-w-3xl md:max-w-4xl lg:max-w-[80rem] wide:max-w-[96rem]'

/** Every page is one column of at most 62rem; only a topic, the one long page, has its contents beside it on a computer. */
const TOPIC_PAGE = /^\/topic\/([^/]+)$/

/** Width of the collapsed sidebar: one button. */
const STRIP = '2.75rem'

/** The contents beside the page; collapsed, a strip as wide on the other side, so that the page stands in the middle. */
const SIDE_OPEN = 'lg:grid-cols-[var(--side,16rem)_minmax(0,62rem)]'
const SIDE_CLOSED = 'lg:grid-cols-[var(--side)_minmax(0,62rem)_var(--side)] lg:justify-center'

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
  // Practice and tests: no navigation (Shell.tsx).
  const focus = useFocus()
  const desktop = useMinWidth(DESKTOP)
  const [side, setSide] = useSlotElement()
  const { sideCollapsed } = useLayout()
  const hasSide = !focus && !!parseTopicParam(TOPIC_PAGE.exec(location.pathname)?.[1])
  const main = useRef<HTMLElement>(null)
  // The page changes its width: what the learner is reading stays where it is.
  const toggle = useCallback(() => keepPlace(main.current, toggleSide), [])
  useBracketKey(desktop && hasSide && chosen !== null, toggle)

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

  const gone = goneIds(useSettings((s) => s.reader))
  const due = dueIds(cards, dayNumber(), gone).length
  const items: NavItem[] = [
    { to: '/', key: 'nav.home', icon: <HomeIcon />, end: true },
    { to: '/review', key: 'nav.review', icon: <ReviewIcon />, badge: due },
    { to: '/mistakes', key: 'nav.mistakes', icon: <MistakeIcon />, badge: asked(Object.keys(mistakes), gone).length },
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

      {/* One column, centred. Focus mode: the question alone. */}
      <div
        className={`mx-auto w-full flex-1 px-4 ${
          hasSide ? `${WIDTH} lg:grid lg:gap-12 ${sideCollapsed ? SIDE_CLOSED : SIDE_OPEN}` : `max-w-3xl ${focus ? 'lg:max-w-[64rem]' : 'lg:max-w-[62rem]'}`
        }`}
        style={(sideCollapsed ? { '--side': STRIP } : {}) as CSSProperties}
      >
        <SideSlots.Provider value={side}>
          {hasSide && (
            <SideColumn label={t('topic.contents')} collapsed={sideCollapsed} onToggle={toggle} inert={chosen === null}>
              <div ref={setSide} />
            </SideColumn>
          )}
          <main ref={main} inert={chosen === null} className={`min-w-0 ${focus ? '' : 'pt-5 pb-28 sm:pb-10'}`}>
            <ErrorBoundary key={location.pathname}>
              <Outlet />
            </ErrorBoundary>
          </main>
        </SideSlots.Provider>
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
