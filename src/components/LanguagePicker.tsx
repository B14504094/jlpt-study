import { useEffect, useRef, useState } from 'react'
import { useDialogFocus } from './dialog.ts'
import { detectLang, translate, type Lang } from '../i18n/index.ts'
import type { Reader } from '../lib/readerPath.ts'
import { useSettings } from '../store/settings.ts'
import { ChevronLeft, ChevronRight } from './icons.tsx'
import { WordSquares } from './Squares.tsx'

/** The first visit, one question at a time: the language of the explanations, then whether the learner reads Chinese. */
export function LanguagePicker() {
  const save = useSettings((s) => s.set)
  // Until a language is chosen the page speaks the browser's.
  const [lang, setLang] = useState<Lang>(() => detectLang(navigator.languages?.length ? navigator.languages : [navigator.language]))
  const [step, setStep] = useState<'language' | 'reader'>('language')
  const t = (key: Parameters<typeof translate>[1]) => translate(lang, key)
  const dialog = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // No Escape-to-close: the two questions must be answered first.
  useDialogFocus(dialog)
  // The next question is read out, and the keyboard starts at its first answer.
  useEffect(() => heading.current?.focus(), [step])

  const choice = (title: string, about: string, onClick: () => void, attrs: { lang?: Lang; 'data-testid': string }) => (
    <li>
      <button type="button" onClick={onClick} className="first-choice" {...attrs}>
        <span className="min-w-0 flex-1">
          <span className="block text-xl font-bold">{title}</span>
          <span className="block text-soft">{about}</span>
        </span>
        <ChevronRight className="shrink-0 text-soft" />
      </button>
    </li>
  )
  const language = (value: Lang) =>
    choice(
      t(`lang.${value}`),
      t(`lang.${value}.sub`),
      () => {
        setLang(value)
        setStep('reader')
      },
      { lang: value, 'data-testid': `lang-${value}` },
    )
  const reads = (reader: Reader) =>
    choice(t(`reader.${reader}`), t(`reader.${reader}.sub`), () => save({ lang, showBoth: false, reader }), { 'data-testid': `reader-${reader}` })

  return (
    <div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="first-title" className="first" data-testid="first-visit" data-step={step}>
      <div lang={lang}>
        <div className="first-word">
          <WordSquares text={t('app.japanese')} tight tappable={false} />
          <span className="text-soft">{t('app.range')}</span>
        </div>
        <h2 ref={heading} id="first-title" tabIndex={-1} className="mt-8 text-title font-bold outline-none">
          {t(step === 'language' ? 'welcome.title' : 'reader.question')}
        </h2>
        <ul className="mt-4 border-b border-line">
          {step === 'language' ? (
            <>
              {language('zh-Hant')}
              {language('en')}
            </>
          ) : (
            <>
              {reads('chinese')}
              {reads('other')}
            </>
          )}
        </ul>
        <div className="mt-3 flex min-h-11 flex-wrap items-center justify-between gap-x-6">
          <p className="text-sm text-soft">{t('welcome.later')}</p>
          {step === 'reader' && (
            <button type="button" className="quiet inline-flex items-center gap-1" onClick={() => setStep('language')} data-testid="first-back">
              <ChevronLeft /> {t('common.back')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
