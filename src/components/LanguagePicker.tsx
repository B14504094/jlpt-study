import { useRef, useState } from 'react'
import { useDialogFocus } from './dialog.ts'
import { detectLang, translate, type Lang } from '../i18n/index.ts'
import { useSettings } from '../store/settings.ts'
import { Button, Toggle } from './ui.tsx'

/** First-visit dialog: choose the explanation language. */
export function LanguagePicker() {
  const save = useSettings((s) => s.set)
  const [lang, setLang] = useState<Lang>(() => detectLang(navigator.languages?.length ? navigator.languages : [navigator.language]))
  const [both, setBoth] = useState(false)
  const t = (key: Parameters<typeof translate>[1]) => translate(lang, key)
  const dialog = useRef<HTMLDivElement>(null)
  // No Escape-to-close: a language must be chosen first.
  useDialogFocus(dialog)

  const option = (value: Lang) => (
    <button
      type="button"
      role="radio"
      aria-checked={lang === value}
      lang={value}
      onClick={() => setLang(value)}
      className={`flex w-full items-center justify-between rounded-2xl border-2 px-4 py-4 text-left transition-colors ${
        lang === value
          ? 'border-indigo-600 bg-indigo-50 dark:border-indigo-400 dark:bg-indigo-950'
          : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900'
      }`}
    >
      <span>
        <span className="block text-lg font-semibold">{t(`lang.${value}`)}</span>
        <span className="block text-sm text-slate-600 dark:text-slate-400">{t(`lang.${value}.sub`)}</span>
      </span>
      <span
        className={`h-5 w-5 rounded-full border-2 ${lang === value ? 'border-indigo-600 bg-indigo-600 ring-2 ring-inset ring-white dark:ring-slate-950' : 'border-slate-300 dark:border-slate-600'}`}
      />
    </button>
  )

  return (
    <div
      ref={dialog}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-4 outline-none sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lang-title"
    >
      <div lang={lang} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-950">
        <p className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">
          <span lang="ja">{t('app.japanese')}</span> · {t('app.range')}
        </p>
        <h2 id="lang-title" className="mt-1 text-2xl font-bold">
          {t('welcome.title')}
        </h2>
        <p className="mt-1 text-slate-600 dark:text-slate-300">{t('welcome.subtitle')}</p>
        <div role="radiogroup" aria-labelledby="lang-title" className="mt-5 space-y-3">
          {option('zh-Hant')}
          {option('en')}
        </div>
        <label className="mt-5 flex items-center justify-between gap-3">
          <span className="text-sm text-slate-700 dark:text-slate-200">{t('welcome.both')}</span>
          <Toggle checked={both} onChange={setBoth} label={t('welcome.both')} />
        </label>
        <Button className="mt-6 w-full" onClick={() => save({ lang, showBoth: both })}>
          {t('welcome.start')}
        </Button>
      </div>
    </div>
  )
}
