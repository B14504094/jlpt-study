import { useRef, useState } from 'react'
import { useDialogFocus } from './dialog.ts'
import { detectLang, translate, type Lang } from '../i18n/index.ts'
import type { Reader } from '../lib/readerPath.ts'
import { useSettings } from '../store/settings.ts'
import { Button } from './ui.tsx'

/** First-visit dialog: choose the explanation language. */
export function LanguagePicker() {
  const save = useSettings((s) => s.set)
  const [lang, setLang] = useState<Lang>(() => detectLang(navigator.languages?.length ? navigator.languages : [navigator.language]))
  // Reads Chinese characters: preselected with Traditional Chinese, until the learner picks an answer.
  const [reader, setReader] = useState<Reader | null>(null)
  const chosenReader: Reader = reader ?? (lang === 'zh-Hant' ? 'chinese' : 'other')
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
      className={`flex w-full items-center justify-between rounded-sm border-2 px-4 py-4 text-left transition-colors ${
        lang === value
          ? 'border-act bg-wash'
          : 'border-line bg-sheet hover:border-edge'
      }`}
    >
      <span>
        <span className="block text-lg font-semibold">{t(`lang.${value}`)}</span>
        <span className="block text-sm text-soft">{t(`lang.${value}.sub`)}</span>
      </span>
      <span
        className={`h-5 w-5 rounded-full border-2 ${lang === value ? 'border-act bg-act ring-2 ring-inset ring-sheet' : 'border-edge'}`}
      />
    </button>
  )

  const readerOption = (value: Reader) => (
    <button
      type="button"
      role="radio"
      aria-checked={chosenReader === value}
      data-testid={`reader-${value}`}
      onClick={() => setReader(value)}
      className={`flex w-full items-center justify-between gap-3 rounded-sm border-2 px-4 py-3 text-left transition-colors ${
        chosenReader === value
          ? 'border-act bg-wash'
          : 'border-line bg-sheet hover:border-edge'
      }`}
    >
      <span>
        <span className="block font-semibold">{t(`reader.${value}`)}</span>
        <span className="block text-sm text-soft">{t(`reader.${value}.sub`)}</span>
      </span>
      <span
        className={`h-5 w-5 shrink-0 rounded-full border-2 ${chosenReader === value ? 'border-act bg-act ring-2 ring-inset ring-sheet' : 'border-edge'}`}
      />
    </button>
  )

  return (
    <div
      ref={dialog}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 outline-none sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lang-title"
    >
      <div lang={lang} className="w-full max-w-md rounded-sm bg-sheet p-6">
        <p className="text-sm font-semibold text-act">
          <span lang="ja">{t('app.japanese')}</span> · {t('app.range')}
        </p>
        <h2 id="lang-title" className="mt-1 text-2xl font-bold">
          {t('welcome.title')}
        </h2>
        <p className="mt-1 text-soft">{t('welcome.subtitle')}</p>
        <div role="radiogroup" aria-labelledby="lang-title" className="mt-5 space-y-3">
          {option('zh-Hant')}
          {option('en')}
        </div>
        <h3 id="reader-title" className="mt-6 font-semibold">
          {t('reader.question')}
        </h3>
        <div role="radiogroup" aria-labelledby="reader-title" className="mt-3 space-y-2">
          {readerOption('chinese')}
          {readerOption('other')}
        </div>
        <Button className="mt-6 w-full" onClick={() => save({ lang, showBoth: false, reader: chosenReader })}>
          {t('welcome.start')}
        </Button>
      </div>
    </div>
  )
}
