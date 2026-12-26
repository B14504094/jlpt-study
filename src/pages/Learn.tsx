import { Link } from 'react-router'
import { availableLevels, levelInfo, topicIndex } from '../data/index.ts'
import { LEVELS, type TopicGroup } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { doneKey } from '../lib/path.ts'
import { topicFits } from '../lib/topicReader.ts'
import { useProgress } from '../store/progress.ts'
import { useSettings } from '../store/settings.ts'
import { Ja } from '../components/Ja.tsx'
import { Loc, Name } from '../components/Loc.tsx'
import { DoneMark, ListRow, PageHeader, Part } from '../components/ui.tsx'
import { ListLinks } from './ListLinks.tsx'

/** Everything there is to learn: a line for each level, then the topics, the practice and the lists. */
export function LearnPage() {
  const t = useT()
  const done = useProgress((s) => s.done)
  const reader = useSettings((s) => s.reader)
  const topicRows = (group: TopicGroup) =>
    topicIndex
      .filter((x) => x.group === group && topicFits(x, reader))
      .map((x) => {
        // Levels with nothing on this topic yet are left out.
        const have = LEVELS.filter((l) => (levelInfo(l).topics[x.id]?.sections ?? 0) > 0)
        const first = have[0]
        const allDone = have.length > 0 && have.every((l) => doneKey.topic(x.id, l) in done)
        const levels = x.levels.filter((l) => have.includes(l))
        return (
          <li key={x.id}>
            <ListRow
              to={first ? `/topic/${x.id}?level=${first}` : `/topic/${x.id}`}
              data-testid={`topic-link-${x.id}`}
              sub={<Loc text={x.summary} />}
              right={
                <>
                  {allDone && <DoneMark />}
                  <span className="shrink-0 text-xs text-soft">{levels.join(' ')}</span>
                </>
              }
            >
              <Name text={x.title} className="font-semibold" />
            </ListRow>
          </li>
        )
      })

  return (
    <div>
      <PageHeader title={t('learn.title')} />

      <ul className="level-lines">
        {availableLevels.map((l) => (
          <li key={l}>
            <b>{l}</b>
            <nav aria-label={t('level.title', { level: l })}>
              {levelInfo(l).path > 0 && (
                <Link to={`/path/${l}`} data-testid={`path-${l}`}>
                  {t('learn.path')}
                </Link>
              )}
              <Link to={`/level/${l}`} data-testid={`lessons-link-${l}`}>
                {t('learn.lessons')}
              </Link>
              <Link to={`/level/${l}?tab=reading`} data-testid={`reading-link-${l}`}>
                {t('level.reading')}
              </Link>
              <Link to={`/level/${l}?tab=listening`} data-testid={`listening-link-${l}`}>
                {t('level.listening')}
              </Link>
              <Link to={`/guide/${l}`} data-testid={`guide-link-${l}`}>
                {t('learn.guide')}
              </Link>
              <Link to={`/mock/${l}`} data-testid={`mock-link-${l}`}>
                {t('learn.mock')}
              </Link>
            </nav>
          </li>
        ))}
      </ul>

      <Part title={t('learn.foundations')}>
        <ul className="rows">
          <li>
            <ListRow to="/kana" data-testid="kana-link" sub={t('learn.kanaAbout')} right={doneKey.kana() in done ? <DoneMark /> : undefined}>
              <span className="font-semibold">{t('kana.title')}</span> <Ja text="ひらがな・カタカナ" className="ml-1 text-soft" />
            </ListRow>
          </li>
          {topicRows('foundations')}
          <li>
            <ListRow to="/conjugation" data-testid="conjugation-link" sub={t('learn.conjAbout')}>
              <span className="font-semibold">{t('conj.title')}</span>
            </ListRow>
          </li>
        </ul>
      </Part>
      <Part title={t('learn.core')}>
        <ul className="rows">{topicRows('core')}</ul>
      </Part>
      <Part title={t('learn.expressions')}>
        <ul className="rows">{topicRows('expressions')}</ul>
      </Part>

      <Part title={t('learn.tools')}>
        <ul className="rows">
          <li>
            <ListRow to="/quiz" data-testid="quiz-link" sub={t('learn.quizAbout')}>
              <span className="font-semibold">{t('learn.quiz')}</span>
            </ListRow>
          </li>
          <li>
            <ListRow to="/conjugation/drill" sub={t('learn.drillAbout')}>
              <span className="font-semibold">{t('conj.drill')}</span>
            </ListRow>
          </li>
          <ListLinks testid="list-link" />
        </ul>
      </Part>
    </div>
  )
}
