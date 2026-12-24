import { useParams } from 'react-router'
import { loadOldWords, parseLevelParam, useLoad } from '../data/index.ts'
import { useT } from '../i18n/index.ts'
import { LessonHead, WordEntry } from '../components/lesson.tsx'
import { Loaded, NotFound } from './common.tsx'

/** The words of a level that people no longer say, with what they say now. Nothing here is practised or tested. */
export function OldWordsPage() {
  const t = useT()
  const level = parseLevelParam(useParams().level)
  const state = useLoad(level && `old/${level}`, () => loadOldWords(level!))
  if (!level) return <NotFound />
  return (
    <Loaded state={state}>
      {(items) =>
        items.length === 0 ? (
          <NotFound />
        ) : (
          <div data-testid="old-words-page">
            <LessonHead title={t('old.pageTitle', { level })} back={`/level/${level}`} where={[t('lesson.count.words', { n: items.length })]} />
            <p className="measure mb-4 text-soft">{t('old.about')}</p>
            <ul className="entries">
              {items.map((v) => (
                <li key={v.id} id={v.id} className="entry">
                  <WordEntry item={v} />
                </li>
              ))}
            </ul>
          </div>
        )
      }
    </Loaded>
  )
}
