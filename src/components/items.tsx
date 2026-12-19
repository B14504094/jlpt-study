import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { GrammarPoint, Level, VocabItem } from '../data/schema.ts'
import PARTICLES from '../data/particles.json'
import { labelled, useLang, useT, type Key } from '../i18n/index.ts'
import { hasKanji, stripFurigana, wordFurigana } from '../lib/furigana.ts'
import { romaji } from '../lib/kana.ts'
import { meaningText } from '../lib/questions.ts'
import { conjugableOf } from '../lib/wordClass.ts'
import type { Mark } from '../lib/types.ts'
import { useSettings } from '../store/settings.ts'
import { AheadNotes } from './Ahead.tsx'
import { Ja } from './Ja.tsx'
import { LangText, Loc } from './Loc.tsx'
import { Chip, SpeakButton } from './ui.tsx'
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
        <Loc text={translation} block className="text-sm text-slate-600 dark:text-slate-300" />
        <AheadNotes level={level} ja={furigana} className="mt-1" />
      </div>
      <SpeakButton text={stripFurigana(furigana)} className="-mr-2" />
    </div>
  )
}

export function WordHead({ item, size = 'md', furigana }: { item: VocabItem; size?: 'md' | 'lg'; furigana?: 'never' }) {
  const showRomaji = useSettings((s) => s.romaji)
  return (
    <span className="inline-flex flex-col">
      <Ja
        text={wordFurigana(item.word, item.reading)}
        furigana={furigana}
        className={size === 'lg' ? 'text-4xl font-semibold leading-relaxed' : 'text-2xl font-semibold leading-relaxed'}
      />
      {showRomaji && furigana !== 'never' && (
        <span lang="en" className="text-xs tracking-wide text-slate-600 dark:text-slate-400">
          {romaji(item.reading, (PARTICLES as Record<string, number[]>)[item.id])}
        </span>
      )}
    </span>
  )
}

export function PosChips({ item }: { item: VocabItem }) {
  const t = useT()
  const lang = useLang()
  return (
    <span className="flex flex-wrap gap-1">
      {item.pos.map((p) => (
        <Chip key={p}>
          <LangText lang={lang}>{t(`pos.${p}` as Key)}</LangText>
        </Chip>
      ))}
    </span>
  )
}

/** Full card for one word: used in lesson lists, feedback and search. */
export function VocabCard({
  item,
  showExample = true,
  id,
  detailLink = true,
  badge,
}: {
  item: VocabItem
  showExample?: boolean
  id?: string
  /** Link verbs and adjectives to their page with the full conjugation table. */
  detailLink?: boolean
  /** Shown beside the speaker button (the level, in search results). */
  badge?: ReactNode
}) {
  const t = useT()
  const lang = useLang()
  const furiganaMode = useSettings((s) => s.furigana)
  // With the reading already shown above the word, a second line with the same kana is noise.
  // The same goes for the romaji under the word (it is the reading in Latin letters).
  const showRomaji = useSettings((s) => s.romaji)
  const showReading = item.reading !== item.word && !(furiganaMode === 'always' && hasKanji(item.word)) && !showRomaji
  const conjugates = detailLink && !item.word.includes('〜') && conjugableOf(item) !== undefined
  // A reader of Chinese: a word written like a Chinese word that means something else is flagged.
  const falseFriend = useSettings((s) => s.reader) === 'chinese' && item.zh === 'false'
  return (
    <div id={id} className="scroll-mt-20 rounded-2xl surface p-4" data-false-friend={falseFriend || undefined}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <WordHead item={item} />
          {showReading && (
            <div lang="ja" className="text-sm text-slate-600 dark:text-slate-400">
              {item.reading}
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {badge}
          <SpeakButton text={item.reading} />
        </div>
      </div>
      {falseFriend && (
        <span data-testid="false-friend" className="mt-1 inline-block rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-800 dark:bg-rose-400/20 dark:text-rose-200">
          {t('kanji.tag.meaningDiffers')}
        </span>
      )}
      <Loc text={meaningText(item)} block className="mt-1 text-base font-medium" />
      <div className="mt-2 flex flex-wrap items-center gap-1">
        <PosChips item={item} />
        {item.tags.map((tag) => (
          <Chip key={tag} className="bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
            {t(`tag.${tag}` as Key)}
          </Chip>
        ))}
      </div>
      {item.alt && item.alt.length > 0 && (
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {labelled(lang, t('lesson.alsoWritten'))}<span lang="ja">{item.alt.join('、')}</span>
        </p>
      )}
      {showExample && (
        <ExampleLine
          className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800"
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
          className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-indigo-600 dark:text-indigo-400"
        >
          {t('conj.table.link')} <ChevronRight />
        </Link>
      )}
    </div>
  )
}

export function GrammarRow({ point, badge }: { point: Pick<GrammarPoint, 'id' | 'pattern' | 'meaning'>; badge?: ReactNode }) {
  return (
    <Link
      to={`/grammar/${point.id}`}
      className="flex items-center gap-3 rounded-2xl surface p-4 hover:border-indigo-300 dark:hover:border-indigo-700"
    >
      <div className="min-w-0 flex-1">
        <div lang="ja" className="text-xl font-semibold">
          {point.pattern}
        </div>
        <Loc text={point.meaning} block className="text-sm text-slate-600 dark:text-slate-300" />
      </div>
      {badge}
      <ChevronRight className="shrink-0 text-slate-400" />
    </Link>
  )
}

/** Short grammar summary shown in answer feedback. */
export function GrammarBrief({ point }: { point: GrammarPoint }) {
  const t = useT()
  const lang = useLang()
  return (
    <div className="rounded-2xl surface p-4">
      <div lang="ja" className="text-xl font-semibold">
        {point.pattern}
      </div>
      <Loc text={point.meaning} block className="font-medium" />
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
        {labelled(lang, t('grammar.formation'))}<span lang="ja">{point.formation}</span>
      </p>
      <Loc text={point.explanation} block className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200" />
      <Link to={`/grammar/${point.id}`} className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-indigo-600 dark:text-indigo-400">
        {t('practice.details')} <ChevronRight />
      </Link>
    </div>
  )
}
