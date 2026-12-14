import { Fragment, type ReactNode } from 'react'
import type { Localized } from '../data/schema.ts'
import type { Txt } from '../lib/types.ts'
import { useLang } from '../i18n/index.ts'
import { stripFurigana } from '../lib/furigana.ts'
import { useSettings } from '../store/settings.ts'
import { Ja } from './Ja.tsx'

// A run of Japanese inside other text: kana, kanji and furigana groups such as {書|か}.
const JA_RUN =
  /((?:\{[^{}|]+\|[^{}|]+\}|[぀-ヿ㐀-䶿一-鿿々〜ー])(?:\{[^{}|]+\|[^{}|]+\}|[぀-ヿ㐀-䶿一-鿿々〜ー・／＋（）　])*)/

/** Quoted Japanese: with furigana when the text carries furigana markup. */
function japanese(textIn: string, key: number): ReactNode {
  // A short word or pattern is kept whole on one line: no 'ま / す-form' or 'うち / に' at a line end.
  // keep-all, not nowrap: with white-space: nowrap Firefox did not move the word to the next line and it
  // ran up to 151 px past a 375 px screen (topic pages).
  const keep = stripFurigana(textIn).length <= 14 ? '[word-break:keep-all]' : ''
  return textIn.includes('{') ? (
    <Ja key={key} text={textIn} className={keep} />
  ) : (
    <span key={key} lang="ja" className={keep}>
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

/**
 * Class of the second-language line. Grey suits a light or dark page; a filled control (a primary
 * button) recolours it through `[&_.loc-other]:…`, see ON_FILL in ui.tsx.
 */
export const LOC_OTHER = 'loc-other'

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
          <LangText lang={other} className={`${LOC_OTHER} ml-2 text-[0.9em] text-slate-600 dark:text-slate-400`}>
            {value(other)}
          </LangText>
        ) : (
          <LangText lang={other} className={`${LOC_OTHER} mt-1.5 block text-[0.9em] text-slate-600 dark:text-slate-300`}>
            {value(other)}
          </LangText>
        ))}
    </Tag>
  )
}

/**
 * A name: the title of a page, lesson, stage or topic, a menu entry, a table heading. Always in the learner's language
 * alone, like the rest of the interface: "show both languages" is for meanings and explanations (`Loc`).
 */
export function Name({ text, className, block = false }: { text: Localized; className?: string; block?: boolean }) {
  const lang = useLang()
  const Tag = block ? 'div' : 'span'
  return (
    <Tag className={className}>
      <LangText lang={lang}>{lang === 'en' ? text.en : text.zhHant}</LangText>
    </Tag>
  )
}

/** Old and new forms of the same Chinese character, so 接續詞 and 接続詞 count as the same word. */
const SAME_CHAR: Record<string, string> = { 續: '続', 來: '来', 聲: '声', 譯: '訳' }
const normalTerm = (s: string) => s.replace(/[續來聲譯]/g, (c) => SAME_CHAR[c])

/**
 * A topic or group name: the title in the learner's language, then the Japanese term. In Chinese
 * the two are often the same word (助詞 助詞), and the second copy is left out.
 */
export function Term({ title, ja, className = '', sep = ' ' }: { title: Localized; ja: string; className?: string; sep?: string }) {
  const lang = useLang()
  const same = lang === 'zh-Hant' && normalTerm(stripFurigana(ja)) === normalTerm(title.zhHant)
  return (
    <>
      <Name text={title} />
      {!same && (
        <>
          {sep}
          <Ja text={ja} className={className} />
        </>
      )}
    </>
  )
}

/** Render a question text of either kind. */
export function TxtView({
  value,
  className,
  furigana,
  tappable,
  fill,
}: {
  value: Txt
  className?: string
  furigana?: 'always' | 'hidden' | 'tap' | 'never'
  tappable?: boolean
  fill?: string
}) {
  if (value.t === 'ja') return <Ja text={value.furi} mark={value.mark} className={className} furigana={furigana} tappable={tappable} fill={fill} />
  return <Loc text={value.text} className={className} />
}
