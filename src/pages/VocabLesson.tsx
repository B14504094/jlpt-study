import { Link, useParams } from 'react-router'
import { loadFoldedKanji, loadVocabLesson, parseLevelParam, useLoad, vocabLessonOrder } from '../data/index.ts'
import type { Level, VocabItem } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import type { FoldedKanji } from '../lib/foldedKanji.ts'
import { wordFurigana } from '../lib/furigana.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'
import { Ja } from '../components/Ja.tsx'
import { LessonEnd, LessonHead, LessonNav, WordEntry, around } from '../components/lesson.tsx'
import { Loaded, NotFound, learnedCount } from './common.tsx'
import { KanjiGlyph, Readings } from './Kanji.tsx'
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
 * For a reader of Chinese: the kanji of this lesson's words that are the same as in Chinese and come up here first
 * (lib/foldedKanji.ts). Their readings and the word are all there is to learn, so they have no lesson of their own.
 */
function LessonKanji({ folded, items }: { folded: readonly FoldedKanji[]; items: readonly VocabItem[] }) {
  const t = useT()
  if (folded.length === 0) return null
  return (
    <section className="page-part" data-testid="lesson-kanji">
      <h2>{t('lesson.kanjiHere')}</h2>
      <p className="text-soft">{t('lesson.kanjiHere.about')}</p>
      <ul className="kanji-rows">
        {folded.map((k) => {
          const word = items.find((v) => v.id === k.word)
          return (
            <li key={k.id}>
              <Link to={`/kanji/${k.id}`} className="kanji-row" data-testid={`lesson-kanji-${k.id}`}>
                <KanjiGlyph char={k.char} />
                <span className="min-w-0">
                  <Readings kanji={k} />
                  {word && (
                    <span className="mt-1 block" data-testid="lesson-kanji-word">
                      <Ja text={wordFurigana(word.word, word.reading)} tappable={false} />
                    </span>
                  )}
                </span>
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
  const practice = `/practice/${level}/vocab/${lesson}`
  const order = vocabLessonOrder(level)
  return (
    <div>
      <LessonHead
        title={vocabLabel.title(level, lesson)}
        back={`/level/${level}`}
        where={[t('lesson.count.words', { n: items.length }), done > 0 && t('lesson.learned', { n: done })]}
        practice={practice}
      />
      <ul className="entries">
        {items.map((v) => (
          <li key={v.id} id={v.id} className="entry">
            <WordEntry item={v} />
          </li>
        ))}
      </ul>
      <LessonKanji folded={folded} items={items} />
      <LessonEnd practice={practice}>
        <SpeedLink level={level} kind="vocab" lesson={lesson} />
      </LessonEnd>
      <LessonNav {...around(order, order.indexOf(lesson), (n) => ({ to: `/level/${level}/vocab/${n}`, name: vocabLabel.short(level, n) }))} />
    </div>
  )
}
