/** What the quiz builder and a running quiz share: the names of sources, the learner's own lists, links and summaries. */
import { useMemo, useRef, useState } from 'react'
import { goneIds, topicIndex, vocabLessonName } from '../data/index.ts'
import { num, useLang, useT, type Key } from '../i18n/index.ts'
import { encodeQuiz, isPersonal, parseSource, type PERSONAL, type QuizConfig, type SourceKind } from '../lib/customQuiz.ts'
import type { Tally } from '../lib/path.ts'
import type { Reader } from '../lib/readerPath.ts'
import { asked, dayNumber, dueIds } from '../lib/srs.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'
import { Button } from '../components/ui.tsx'

export const KIND_LABEL: Record<SourceKind, Key> = {
  vocab: 'level.vocab',
  grammar: 'level.grammar',
  kanji: 'level.kanji',
  topic: 'quiz.src.topics',
  conj: 'quiz.src.conj',
  reading: 'level.reading',
  listening: 'level.listening',
}

/** Labels for sources: a short one for the chip, a full one for lists and results. */
export function useSourceLabels() {
  const t = useT()
  const lang = useLang()
  const sep = t('quiz.sep')
  const short = (key: string): string => {
    if (isPersonal(key)) return t(key === 'mistakes' ? 'quiz.mistakes' : 'quiz.due')
    const s = parseSource(key)
    if (!s) return key
    switch (s.kind) {
      case 'vocab': {
        const name = vocabLessonName(s.level, Number(s.id))
        return name ? (lang === 'en' ? name.en : name.zhHant) : s.id
      }
      case 'grammar':
      case 'kanji':
        return s.id
      case 'topic': {
        const x = topicIndex.find((x) => x.id === s.id)
        return x ? (lang === 'en' ? x.title.en : x.title.zhHant) : s.id
      }
      case 'conj':
        return t(`conj.form.${s.id}` as Key)
      case 'reading':
        return t(`reading.format.${s.id}` as Key)
      case 'listening':
        return t(`listening.format.${s.id}` as Key)
    }
  }
  const full = (key: string): string => {
    if (isPersonal(key)) return short(key)
    const s = parseSource(key)
    if (!s) return key
    const lesson = s.kind === 'vocab' && vocabLessonName(s.level, Number(s.id)) ? short(key) : t('common.lesson', { n: s.id })
    const what = s.kind === 'vocab' || s.kind === 'grammar' || s.kind === 'kanji' ? lesson : short(key)
    return [s.level, t(KIND_LABEL[s.kind]), what].join(sep)
  }
  return { short, full }
}

/** The learner's mistakes and due cards right now. */
export function usePersonalLists(): Record<(typeof PERSONAL)[number], string[]> {
  const mistakes = useProgress((s) => s.mistakes)
  const cards = useProgress((s) => s.cards)
  const gone = goneIds(useSettings((s) => s.reader))
  return useMemo(() => ({ mistakes: asked(Object.keys(mistakes), gone), due: dueIds(cards, dayNumber(), gone) }), [mistakes, cards, gone])
}

/** A link that opens this quiz in the app (the same page on any device). */
export function quizLink(config: QuizConfig, seed: number, fingerprint?: string, vs?: Tally): string {
  return `${window.location.href.split('#')[0]}#${quizPath(config, seed, fingerprint, vs)}`
}

export function quizPath(config: QuizConfig, seed: number, fingerprint?: string, vs?: Tally): string {
  return `/quiz/take/${seed >>> 0}?${encodeQuiz({ config, seed, fingerprint, vs })}`
}

/** A config to edit: `mistakes` and `due` mean the learner's own lists again, and the questions are for this learner. */
export function withoutLists({ lists: _lists, reader: _reader, pick: _pick, personalLater: _later, ...config }: QuizConfig): QuizConfig {
  return config
}

/** A config for new questions: made the new way, for this learner. (The same questions again keep the config as it is.) */
export const forNewQuestions = ({ pick: _pick, ...config }: QuizConfig, reader: Reader): QuizConfig => ({ ...config, v: 3, reader })

export function countSummary(t: ReturnType<typeof useT>, count: QuizConfig['count']): string {
  return count === 'all' ? t('quiz.count.all') : t('quiz.summary.questions', { n: num(count) })
}

export function timeSummary(t: ReturnType<typeof useT>, config: QuizConfig): string[] {
  if (config.mode !== 'test') return []
  return config.perQuestion ? [t('quiz.perQuestion', { n: config.perQuestion })] : config.minutes ? [t('quiz.minutes', { n: config.minutes })] : []
}

export function configSummary(t: ReturnType<typeof useT>, config: QuizConfig): string {
  return [t('quiz.summary.sources', { n: config.sources.length }), countSummary(t, config.count), t(`quiz.mode.${config.mode}`), ...timeSummary(t, config)].join(t('quiz.sep'))
}

export function SharePanel({ link, score }: { link: string; score?: Tally }) {
  const t = useT()
  const [copied, setCopied] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  return (
    <div data-testid="share-panel">
      <p className="text-sm">{score ? t('quiz.share.withScore', { correct: score.correct, total: score.total }) : t('quiz.share.about')}</p>
      <div className="mt-2 flex gap-2">
        <input
          ref={input}
          readOnly
          value={link}
          aria-label={t('quiz.share.link')}
          data-testid="share-link"
          onFocus={(e) => e.currentTarget.select()}
          className="min-h-11 min-w-0 flex-1 rounded-sm border border-edge bg-sheet px-3 text-sm"
        />
        <Button
          variant="secondary"
          data-testid="share-copy"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link)
            } catch {
              // No clipboard (an old browser, or not allowed): select the text so it can be copied by hand.
              input.current?.select()
            }
            setCopied(true)
          }}
        >
          {copied ? t('quiz.share.copied') : t('quiz.share.copy')}
        </Button>
      </div>
    </div>
  )
}
