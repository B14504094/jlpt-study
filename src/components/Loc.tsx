import { Fragment, type ReactNode } from 'react'
import type { Localized } from '../data/schema.ts'
import type { Txt } from '../lib/types.ts'
import { useLang } from '../i18n/index.ts'
import { stripFurigana } from '../lib/furigana.ts'
import { useSettings } from '../store/settings.ts'
import { Ja, JaText } from './Ja.tsx'

// A run of Japanese inside other text: kana, kanji and furigana groups such as {書|か}.
const JA_RUN =
  /((?:\{[^{}|]+\|[^{}|]+\}|[぀-ヿ㐀-䶿一-鿿々〜ー])(?:\{[^{}|]+\|[^{}|]+\}|[぀-ヿ㐀-䶿一-鿿々〜ー・／＋（）　])*)/

/** Quoted Japanese: with furigana when the text carries furigana markup. It breaks between phrases, as every sentence does. */
function japanese(textIn: string, key: number, narrow?: boolean): ReactNode {
  return textIn.includes('{') ? <Ja key={key} text={textIn} narrow={narrow} /> : <JaText key={key} text={textIn} narrow={narrow && 'quote'} />
}

const NBSP = '\u00a0'

/** ✗ (wrong) or ○ (right) before a sentence, with the bracket it may stand in. */
const MARK = /[（(]?[✗✕○] ?$/

/**
 * The text before a sentence, with the 「 that opens it in Chinese. A mark at its end stays on the line on which the sentence
 * starts: it is one piece with the 「, or in English with a space that does not break, and no line ends after either of
 * them. The sentence itself wraps as everywhere (Ja.tsx).
 */
function opening(text: string, quote: '「' | ''): ReactNode {
  const mark = MARK.exec(text)
  if (!mark) return text + quote
  return (
    <>
      {text.slice(0, mark.index)}
      <span className="whitespace-nowrap">{mark[0].trimEnd() + (quote || NBSP)}</span>
    </>
  )
}

/** Wrap Japanese that appears inside English or Chinese text in `lang="ja"`. */
function withJapanese(textIn: string, lang: 'en' | 'zh-Hant', narrow?: boolean): ReactNode {
  // Every second part is Japanese. In Chinese text it is always written inside 「 」.
  const zh = lang === 'zh-Hant'
  const parts = textIn.split(zh ? /「([^」]*)」/ : JA_RUN)
  return parts.map((p, i) => {
    if (i % 2 === 1) return japanese(p, i, narrow)
    // (Furigana that got outside the 「」 cannot be drawn: the word alone, never the code. npm run validate reports such a text.)
    const plain = stripFurigana(p)
    // (A mark before other words, ✗ Not natural, keeps to them too.)
    const text = (zh && i > 0 ? '」' : '') + plain.replace(/([✗✕○]) (?=\S)/g, `$1${NBSP}`)
    // (A ○ between two pieces of Japanese is a part of the sentence: 項目に○をつける.)
    const last = i === parts.length - 1 || (!zh && i > 0 && p === '○')
    return (
      <Fragment key={i}>
        {last ? text : opening(text, zh ? '「' : '')}
        {/* (Safari does not break between a mark and the Japanese after it: it cut the word instead.) */}
        {!zh && /[、。！？]$/.test(p) && <wbr />}
      </Fragment>
    )
  })
}

export function LangText({ lang, children, className, narrow }: { lang: 'en' | 'zh-Hant'; children: string; className?: string; narrow?: boolean }) {
  return (
    <span lang={lang} className={className}>
      {withJapanese(children, lang, narrow)}
    </span>
  )
}

interface LocProps {
  text: Localized
  className?: string
  /** Put the second language on the same line instead of below. */
  inline?: boolean
  block?: boolean
  /** In a narrow column: see Ja.tsx. */
  narrow?: boolean
}

/**
 * Class of the second-language line. Grey suits a light or dark page; a filled control (a primary
 * button) recolours it through `[&_.loc-other]:…`, see ON_FILL in ui.tsx.
 */
export const LOC_OTHER = 'loc-other'

/** Meaning / explanation text in the learner's language, or both when "show both" is on. */
export function Loc({ text, className = '', inline = false, block = false, narrow }: LocProps) {
  const lang = useLang()
  const both = useSettings((s) => s.showBoth)
  const other = lang === 'en' ? 'zh-Hant' : 'en'
  const value = (l: 'en' | 'zh-Hant') => (l === 'en' ? text.en : text.zhHant)
  const Tag = block ? 'div' : 'span'
  return (
    <Tag className={className}>
      <LangText lang={lang} narrow={narrow}>
        {value(lang)}
      </LangText>
      {both &&
        (inline ? (
          <LangText lang={other} narrow={narrow} className={`${LOC_OTHER} ml-2 text-[0.9em] text-soft`}>
            {value(other)}
          </LangText>
        ) : (
          <LangText lang={other} narrow={narrow} className={`${LOC_OTHER} mt-1.5 block text-[0.9em] text-soft`}>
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
export function Name({ text, className, block = false, narrow }: { text: Localized; className?: string; block?: boolean; narrow?: boolean }) {
  const lang = useLang()
  const Tag = block ? 'div' : 'span'
  return (
    <Tag className={className}>
      <LangText lang={lang} narrow={narrow}>
        {lang === 'en' ? text.en : text.zhHant}
      </LangText>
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
}: {
  value: Txt
  className?: string
  furigana?: 'always' | 'hidden' | 'tap' | 'never'
  tappable?: boolean
}) {
  if (value.t === 'ja') return <Ja text={value.furi} mark={value.mark} className={className} furigana={furigana} tappable={tappable} />
  return <Loc text={value.text} className={className} />
}
