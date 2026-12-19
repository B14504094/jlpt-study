import { Link, useParams } from 'react-router'
import { levelInfo, loadFoldedKanji, loadVocabLesson, parseLevelParam, useLoad, vocabLessonOrder } from '../data/index.ts'
import type { Level, VocabItem } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import type { FoldedKanji } from '../lib/foldedKanji.ts'
import { wordFurigana } from '../lib/furigana.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'
import { Ja } from '../components/Ja.tsx'
import { VocabCard } from '../components/items.tsx'
import { PageHeader, ProgressBar, btn } from '../components/ui.tsx'
import { Loaded, NotFound, learnedCount } from './common.tsx'
import { Readings } from './Kanji.tsx'
import { SpeedLink } from './Speed.tsx'
import { useVocabLessonLabel } from './vocabLabel.ts'

export function VocabLessonPage() {
  const params = useParams()
  const level = parseLevelParam(params.level)
  const lesson = Number(params.lesson)
  const reader = useSettings((s) => s.reader)
  // Only this lesson's words are loaded, not the whole level; for a reader of Chinese also its kanji.
  const state = useLoad(level && `${level}/${lesson}/${reader}`, async () => {
    const [items, folded] = await Promise.all([loadVocabLesson(level!, lesson), reader === 'chinese' ? loadFoldedKanji(level!, lesson) : []])
    return { items, folded }
  })
  if (!level || !Number.isInteger(lesson) || lesson < 1) return <NotFound />
  return <Loaded state={state}>{({ items, folded }) => <VocabLessonBody level={level} items={items} folded={folded} lesson={lesson} />}</Loaded>
}

/**
 * Previous / next lesson links shared by the vocabulary, grammar and kanji lesson pages. `order` is
 * the study order when it is not 1…count (N5 vocabulary: the named greetings lesson comes first).
 */
export function LessonNav({ base, lesson, count, order }: { base: string; lesson: number; count: number; order?: readonly number[] }) {
  const t = useT()
  const lessons = order ?? Array.from({ length: count }, (_, i) => i + 1)
  const at = lessons.indexOf(lesson)
  const prev = at > 0 ? lessons[at - 1] : undefined
  const next = at >= 0 && at < lessons.length - 1 ? lessons[at + 1] : undefined
  return (
    <div className="mt-5 grid grid-cols-2 gap-2">
      {prev !== undefined ? (
        <Link to={`${base}/${prev}`} className={btn('secondary', 'justify-self-start')}>
          ← {t('lesson.prev')}
        </Link>
      ) : (
        <span />
      )}
      {next !== undefined && (
        <Link to={`${base}/${next}`} className={btn('secondary', 'col-start-2 justify-self-end')} data-testid="next-lesson">
          {t('lesson.next')} →
        </Link>
      )}
    </div>
  )
}

/**
 * For a reader of Chinese: the kanji of this lesson's words that are the same as in Chinese and come up here first
 * (lib/foldedKanji.ts). Their readings and the word are all there is to learn, so they have no lesson of their own.
 */
function LessonKanji({ folded, items }: { folded: readonly FoldedKanji[]; items: readonly VocabItem[] }) {
  const t = useT()
  if (folded.length === 0) return null
  return (
    <section className="mt-6" data-testid="lesson-kanji">
      <h2 className="font-semibold">{t('lesson.kanjiHere')}</h2>
      <p className="mb-2 text-sm text-slate-600 dark:text-slate-300">{t('lesson.kanjiHere.about')}</p>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {folded.map((k) => {
          const word = items.find((v) => v.id === k.word)
          return (
            <li key={k.id}>
              <Link
                to={`/kanji/${k.id}`}
                className="flex h-full items-center gap-3 rounded-2xl surface p-3 hover:border-indigo-300 dark:hover:border-indigo-700"
                data-testid={`lesson-kanji-${k.id}`}
              >
                <span lang="ja" className="text-3xl font-semibold">
                  {k.char}
                </span>
                <div className="min-w-0 flex-1">
                  <Readings kanji={k} />
                  {word && (
                    <p className="mt-1 text-sm" data-testid="lesson-kanji-word">
                      <Ja text={wordFurigana(word.word, word.reading)} />
                    </p>
                  )}
                </div>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function VocabLessonBody({ level, items, folded, lesson }: { level: Level; items: VocabItem[]; folded: readonly FoldedKanji[]; lesson: number }) {
  const t = useT()
  const vocabLabel = useVocabLessonLabel()
  const cards = useProgress((s) => s.cards)
  if (items.length === 0) return <NotFound />
  const done = learnedCount(
    cards,
    items.map((v) => v.id),
  )
  const practice = (extra: string) => (
    <Link to={`/practice/${level}/vocab/${lesson}`} className={btn('primary', extra)} data-testid="practice">
      {t('lesson.practice')}
    </Link>
  )
  return (
    <div>
      <PageHeader title={vocabLabel.title(level, lesson)} back={`/level/${level}`} />
      <div className="mb-4 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <ProgressBar value={done} max={items.length} />
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{t('lesson.learned', { n: done, m: items.length })}</p>
        </div>
        {practice('shrink-0')}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {items.map((v) => (
          <VocabCard key={v.id} item={v} id={v.id} />
        ))}
      </div>
      <LessonKanji folded={folded} items={items} />
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        {practice('w-full')}
        <SpeedLink level={level} kind="vocab" lesson={lesson} className="w-full" />
      </div>
      <LessonNav base={`/level/${level}/vocab`} lesson={lesson} count={levelInfo(level).vocabLessons} order={vocabLessonOrder(level)} />
    </div>
  )
}
