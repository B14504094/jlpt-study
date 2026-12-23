import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useT } from '../i18n/index.ts'
import { downloadExport } from '../lib/backup.ts'
import { forgetAllResume } from '../lib/resume.ts'
import { dayKey } from '../lib/srs.ts'
import { pickProgress, useProgress } from '../store/progress.ts'
import { pickSettings, useSettings } from '../store/settings.ts'

function Fallback() {
  const t = useT()
  const btn =
    'inline-flex min-h-11 items-center rounded-sm border border-edge px-4 font-semibold hover:bg-wash'
  return (
    <div role="alert" data-testid="error-boundary" className="rounded-sm border border-edge bg-sheet p-5">
      <h1 className="text-lg font-bold">{t('error.title')}</h1>
      <p className="mt-2 text-sm">{t('error.body')}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link to="/" className={btn}>
          {t('error.home')}
        </Link>
        <button type="button" className={btn} onClick={() => window.location.reload()}>
          {t('error.reload')}
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => downloadExport(pickProgress(useProgress.getState()), pickSettings(useSettings.getState()), dayKey())}
        >
          {t('error.export')}
        </button>
      </div>
    </div>
  )
}

/** Catches a crash in a page so the layout and the learner's saved progress stay usable. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  /** A test or session saved for a reload (src/lib/resume.ts) in a shape this build cannot read crashes the page
   * again on every visit until the tab is closed: forget it and try once more, starting the page afresh. */
  private retried = false
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack)
    if (forgetAllResume() > 0 && !this.retried) {
      this.retried = true
      this.setState({ failed: false })
    }
  }
  render() {
    return this.state.failed ? <Fallback /> : this.props.children
  }
}
