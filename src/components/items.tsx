import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { GrammarPoint, KanjiWord, Level, OldWord, VocabItem } from '../data/schema.ts'
import PARTICLES from '../data/particles.json'
import { labelled, useLang, useT, type Key } from '../i18n/index.ts'
import { hasKanji, wordFurigana } from '../lib/furigana.ts'
import { romaji } from '../lib/kana.ts'
import { NO_NA, posNames } from '../lib/posNames.ts'
import { meaningText } from '../lib/questions.ts'
import { conjugableOf } from '../lib/wordClass.ts'
import type { Mark } from '../lib/types.ts'
import { useSettings } from '../store/settings.ts'
import { AheadNotes } from './Ahead.tsx'
import { Ja, JaText, JaWords } from './Ja.tsx'
import { LangText, Loc } from './Loc.tsx'
import { SpeakButton } from './ui.tsx'
import { ChevronRight } from './icons.tsx'

/** Range of the first match of any of a grammar point's keys in a sentence. */
export function patternMark(sentence: string, keys: readonly string[]): Mark | undefined {
  for (const k of keys) {
    try {
      const m = new RegExp(k).exec(sentence)
      if (m && m[0].length > 0) return { start: m.index, end: m.index + m[0].length, mode: 'highlight' }
    } catch {
      // ignore a bad expression; validation reports it
    }
  }
  return undefined
}

export function targetMark(sentence: string, target: string): Mark | undefined {
  const start = sentence.indexOf(target)
  return start < 0 ? undefined : { start, end: start + target.length, mode: 'highlight' }
}

export function ExampleLine({
  furigana,
  translation,
  mark,
  level,
  className = '',
}: {
  furigana: string
  translation: { en: string; zhHant: string }
  mark?: Mark
  /** The level whose study path shows the sentence: notes on grammar it uses ahead of time. */
  level?: Level
  className?: string
}) {
  return (
    <div className={`flex items-start gap-1 ${className}`}>
      <div className="min-w-0 flex-1">
        <Ja text={furigana} mark={mark} block className="text-lg leading-loose" />
        <Loc text={translation} block className="text-sm text-soft" />
        <AheadNotes level={level} ja={furigana} className="mt-1" />
      </div>
      <SpeakButton text={furigana} className="-mr-2" />
    </div>
  )
}

/** A word with its reading, said once: above the kanji, or after it where readings are hidden, or in romaji. */
export function WordHead({ item, size = 'md', furigana }: { item: VocabItem; size?: 'md' | 'lg'; furigana?: 'never' }) {
  // (Safari makes the box of a word with a long reading too narrow, and cuts the word: 奉|る.)
  const whole = item.word.length <= 6 ? 'whitespace-nowrap' : ''
  return (
    <span className="inline-flex flex-col">
      <Ja
        text={wordFurigana(item.word, item.reading)}
        furigana={furigana}
        className={`${size === 'lg' ? 'text-4xl' : 'text-2xl'} font-semibold leading-relaxed ${whole}`}
      />
      {furigana !== 'never' && <WordReading item={item} />}
    </span>
  )
}

/** The reading under a word: only when it is not above the kanji already. */
export function WordReading({ item }: { item: VocabItem }) {
  const showRomaji = useSettings((s) => s.romaji)
  const furiganaMode = useSettings((s) => s.furigana)
  if (showRomaji)
    return (
      <span lang="en" className="text-xs tracking-wide text-soft">
        {romaji(item.reading, (PARTICLES as Record<string, number[]>)[item.id])}
      </span>
    )
  if (item.reading === item.word || (furiganaMode === 'always' && hasKanji(item.word))) return null
  return (
    <span lang="ja" className="text-sm text-soft">
      {item.reading}
    </span>
  )
}

/**
 * What else there is to know about a word, in one quiet line: a warning for a reader of Chinese when it is written like a
 * Chinese word that means something else, its word class, how it is used, and other ways to write it.
 */
export function WordNotes({ item }: { item: VocabItem | OldWord }) {
  const t = useT()
  const lang = useLang()
  const falseFriend = useSettings((s) => s.reader) === 'chinese' && item.zh === 'false'
  const classes = posNames(item.pos).map((k) => t(k))
  const tags = item.tags.map((tag) => t(`tag.${tag}` as Key))
  const direct = NO_NA[item.word]
  return (
    <div className="word-notes">
      {'now' in item && <OldNote item={item} />}
      {falseFriend && (
        <p data-testid="false-friend" className="font-semibold text-act">
          {t('kanji.tag.meaningDiffers')}
        </p>
      )}
      <p>
        <LangText lang={lang}>{(direct ? classes : [...classes, ...tags]).join(' ‧ ')}</LangText>
        {direct && (
          <>
            {' ‧ '}
            <span data-testid="no-na">
              <LangText lang={lang}>{labelled(lang, t('pos.adj-na.direct'))}</LangText>
              <Ja text={direct} />
            </span>
            {tags.length > 0 && ' ‧ '}
            <LangText lang={lang}>{tags.join(' ‧ ')}</LangText>
          </>
        )}
        {item.alt && item.alt.length > 0 && (
          <>
            {' ‧ '}
            {labelled(lang, t('lesson.alsoWritten'))}
            <JaWords words={item.alt} />
          </>
        )}
      </p>
      {item.after && (
        <p data-testid="sound-change">
          {labelled(lang, t(/^\{[一二三四五六七八九十百千万]+\|/.test(item.after[0]) ? 'lesson.after.number' : 'lesson.after.word'))}
          {item.after.map((w, i) => (
            <span key={w}>
              {i > 0 && '、'}
              <Ja text={w} overhang={false} />
            </span>
          ))}
        </p>
      )}
    </div>
  )
}

/** On a word people no longer say: what they say now, and why it is on the list of older words. */
function OldNote({ item }: { item: OldWord }) {
  const t = useT()
  const lang = useLang()
  return (
    <div className="old-note" data-testid="old-note">
      <p className="font-semibold">
        {item.now.length > 0 ? labelled(lang, t('old.now')) : t('old.title')}
        {item.now.map((w, i) => (
          <span key={w}>
            {i > 0 && '、'}
            <Ja text={w} overhang={false} />
          </span>
        ))}
      </p>
      <Loc text={item.note} block />
    </div>
  )
}

/** Full card for one word: used in lesson lists, feedback and search. */
export function VocabCard({
  item,
  showExample = true,
  id,
  detailLink = true,
  badge,
  plain = false,
  headless = false,
}: {
  item: VocabItem
  showExample?: boolean
  id?: string
  /** Link verbs and adjectives to their page with the full conjugation table. */
  detailLink?: boolean
  /** Shown beside the speaker button (the level, in search results). */
  badge?: ReactNode
  /** Part of another block (feedback): no outline of its own. */
  plain?: boolean
  /** The word, its reading and its meaning are already shown right above. */
  headless?: boolean
}) {
  const t = useT()
  const conjugates = detailLink && !item.word.includes('〜') && conjugableOf(item) !== undefined
  // A reader of Chinese: a word written like a Chinese word that means something else is flagged.
  const falseFriend = useSettings((s) => s.reader) === 'chinese' && item.zh === 'false'
  return (
    <div id={id} className={plain ? undefined : 'item-card'} data-false-friend={falseFriend || undefined}>
      {!headless && (<div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <WordHead item={item} />
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {badge}
          <SpeakButton text={wordFurigana(item.word, item.reading)} />
        </div>
      </div>)}
      {!headless && <Loc text={meaningText(item)} block className="mt-1 text-base font-medium" />}
      <WordNotes item={item} />
      {showExample && (
        <ExampleLine
          className="mt-2"
          furigana={item.example.furigana}
          translation={{ en: item.example.en, zhHant: item.example.zhHant }}
          mark={targetMark(item.example.ja, item.example.target)}
          level={item.level}
        />
      )}
      {conjugates && (
        <Link
          to={`/word/${item.id}`}
          data-testid="word-link"
          className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-act"
        >
          {t('conj.table.link')} <ChevronRight />
        </Link>
      )}
    </div>
  )
}

/** A word on one line of a list: it opens the word's page. */
export function WordRow({ item }: { item: KanjiWord }) {
  return (
    <li className="line-row">
      <Link to={`/word/${item.id}`} data-testid="word-row">
        <span className="min-w-0 flex-1">
          <Ja text={wordFurigana(item.word, item.reading)} tappable={false} className="text-xl font-semibold leading-relaxed" />
          <Loc text={meaningText(item)} block className="text-soft" />
        </span>
      </Link>
      <SpeakButton text={wordFurigana(item.word, item.reading)} className="-mr-2" />
    </li>
  )
}

/** The same for a grammar point. */
export function PointRow({ point }: { point: Pick<GrammarPoint, 'id' | 'pattern' | 'meaning'> }) {
  return (
    <li className="line-row">
      <Link to={`/grammar/${point.id}`} data-testid="point-row">
        <span className="min-w-0 flex-1">
          <JaText text={point.pattern} className="text-xl font-semibold leading-relaxed" />
          <Loc text={point.meaning} block className="text-soft" />
        </span>
        <ChevronRight className="shrink-0 text-soft" />
      </Link>
    </li>
  )
}

export function GrammarRow({ point, badge }: { point: Pick<GrammarPoint, 'id' | 'pattern' | 'meaning'>; badge?: ReactNode }) {
  return (
    <Link
      to={`/grammar/${point.id}`}
      className="item-row"
    >
      <div className="min-w-0 flex-1">
        <JaText text={point.pattern} className="block text-xl font-semibold" />
        <Loc text={point.meaning} block className="text-sm text-soft" />
      </div>
      {badge}
      <ChevronRight className="shrink-0 text-soft" />
    </Link>
  )
}

/** Short grammar summary shown in answer feedback. */
export function GrammarBrief({ point, headless = false }: { point: GrammarPoint; /** Pattern and meaning are already shown right above. */ headless?: boolean }) {
  const t = useT()
  const lang = useLang()
  return (
    <div>
      {!headless && (
        <>
          <JaText text={point.pattern} className="block text-xl font-semibold" />
          <Loc text={point.meaning} block className="font-medium" />
        </>
      )}
      <p className="text-soft">
        {labelled(lang, t('grammar.formation'))}<JaText text={point.formation} />
      </p>
      <Loc text={point.explanation} block className="measure mt-2" />
      <Link to={`/grammar/${point.id}`} className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-act">
        {t('practice.details')} <ChevronRight />
      </Link>
    </div>
  )
}
