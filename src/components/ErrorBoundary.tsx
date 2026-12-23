import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useT } from '../i18n/index.ts'
import { downloadExport } from '../lib/backup.ts'
import { forgetAllResume } from '../lib/resume.ts'
import { dayKey } from '../lib/srs.ts'
import { pickProgress, useProgress } from '../store/progress.ts'
import { pickSettings, useSettings } from '../store/settings.ts'
import { Button, btn } from './ui.tsx'

function Fallback() {
  const t = useT()
  return (
    <div role="alert" data-testid="error-boundary" className="border-y border-line py-10">
      <h1 className="text-title font-bold">{t('error.title')}</h1>
      <p className="measure mt-2 text-soft">{t('error.body')}</p>
      <div className="actions">
        <Button onClick={() => window.location.reload()}>{t('error.reload')}</Button>
        <Link to="/" className={btn('secondary')}>
          {t('error.home')}
        </Link>
        <Button
          variant="ghost"
          onClick={() => downloadExport(pickProgress(useProgress.getState()), pickSettings(useSettings.getState()), dayKey())}
        >
          {t('error.export')}
        </Button>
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
