import { Fragment, type ReactNode } from 'react'
import type { Localized } from '../data/schema.ts'
import type { Txt } from '../lib/types.ts'
import { useLang } from '../i18n/index.ts'
import { useSettings } from '../store/settings.ts'
import { Ja } from './Ja.tsx'

// A run of Japanese inside other text: kana, kanji and furigana groups such as {書|か}.
const JA_RUN =
  /((?:\{[^{}|]+\|[^{}|]+\}|[぀-ヿ㐀-䶿一-鿿々〜ー])(?:\{[^{}|]+\|[^{}|]+\}|[぀-ヿ㐀-䶿一-鿿々〜ー・／＋（）　])*)/

/** Quoted Japanese: with furigana when the text carries furigana markup. */
function japanese(textIn: string, key: number): ReactNode {
  return textIn.includes('{') ? (
    <Ja key={key} text={textIn} />
  ) : (
    <span key={key} lang="ja">
      {textIn}
    </span>
  )
}

/** Wrap Japanese that appears inside English or Chinese text in `lang="ja"`. */
function withJapanese(textIn: string, lang: 'en' | 'zh-Hant'): ReactNode {
  if (lang === 'zh-Hant') {
    // In Chinese text, Japanese is always written inside 「 」.
    const parts = textIn.split(/(「[^」]*」)/)
    return parts.map((p, i) =>
      p.startsWith('「') && p.endsWith('」') ? (
        <Fragment key={i}>「{japanese(p.slice(1, -1), i)}」</Fragment>
      ) : (
        <Fragment key={i}>{p}</Fragment>
      ),
    )
  }
  const parts = textIn.split(JA_RUN)
  return parts.map((p, i) => (i % 2 === 1 ? japanese(p, i) : <Fragment key={i}>{p}</Fragment>))
}

export function LangText({ lang, children, className }: { lang: 'en' | 'zh-Hant'; children: string; className?: string }) {
  return (
    <span lang={lang} className={className}>
      {withJapanese(children, lang)}
    </span>
  )
}

interface LocProps {
  text: Localized
  className?: string
  /** Put the second language on the same line instead of below. */
  inline?: boolean
  block?: boolean
}

/** Meaning / explanation text in the learner's language, or both when "show both" is on. */
export function Loc({ text, className = '', inline = false, block = false }: LocProps) {
  const lang = useLang()
  const both = useSettings((s) => s.showBoth)
  const other = lang === 'en' ? 'zh-Hant' : 'en'
  const value = (l: 'en' | 'zh-Hant') => (l === 'en' ? text.en : text.zhHant)
  const Tag = block ? 'div' : 'span'
  return (
    <Tag className={className}>
      <LangText lang={lang}>{value(lang)}</LangText>
      {both &&
        (inline ? (
          <LangText lang={other} className="ml-2 text-[0.9em] text-slate-600 dark:text-slate-400">
            {value(other)}
          </LangText>
        ) : (
          <LangText lang={other} className="mt-0.5 block text-[0.9em] text-slate-600 dark:text-slate-400">
            {value(other)}
          </LangText>
        ))}
    </Tag>
  )
}

/** Render a question text of either kind. */
export function TxtView({
  value,
  className,
  furigana,
  tappable,
}: {
  value: Txt
  className?: string
  furigana?: 'always' | 'hidden' | 'tap' | 'never'
  tappable?: boolean
}) {
  if (value.t === 'ja') return <Ja text={value.furi} mark={value.mark} className={className} furigana={furigana} tappable={tappable} />
  return <Loc text={value.text} className={className} />
}
