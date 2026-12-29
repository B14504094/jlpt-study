import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useLocation, useParams, useSearchParams } from 'react-router'
import { loadTopic, parseLevelParam, parseTopicParam, topicIndex, topicsAt, useLoad } from '../data/index.ts'
import type { Level, TopicFile, TopicId } from '../data/schema.ts'
import { movedSection } from '../data/topicSplits.ts'
import { useLang, useT } from '../i18n/index.ts'
import { readingOf, stripFurigana } from '../lib/furigana.ts'
import { PASS_SHARE, doneKey } from '../lib/path.ts'
import { memoryOf } from '../lib/asked.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { TOPIC_ROUND, quizRefs, topicRound } from '../lib/topicDrill.ts'
import { topicFor } from '../lib/topicReader.ts'
import { numberQuestions } from '../lib/practiceSession.ts'
import { mixTypes, typeAllowed, type PracticeType } from '../lib/practiceTypes.ts'
import { useCanListen } from '../lib/speech.ts'
import type { Question } from '../lib/types.ts'
import { useSettings } from '../store/settings.ts'
import { useAsked } from '../store/asked.ts'
import { newStart } from '../store/opened.ts'
import { useProgress } from '../store/progress.ts'
import { Ja } from '../components/Ja.tsx'
import { LessonEnd, around } from '../components/lesson.tsx'
import { Loc, Name } from '../components/Loc.tsx'
import { Session } from '../components/Session.tsx'
import { QuizRow, SectionBody } from '../components/study.tsx'
import { SideSlot } from '../components/Shell.tsx'
import { PageHeader, Segmented } from '../components/ui.tsx'
import { Loaded, NotFound } from './common.tsx'
import { NextStep, StepNav } from './StepNav.tsx'

const EMPTY = new Map()
/** Numbers by ear in a round of the numbers page. */
const HEARD_NUMBERS = 4

export function topicTitle(id: TopicId) {
  return topicIndex.find((t) => t.id === id)!
}

export function TopicPage() {
  const id = parseTopicParam(useParams().id)
  const reader = useSettings((s) => s.reader)
  const state = useLoad(id, () => loadTopic(id!))
  if (!id) return <NotFound />
  return <Loaded state={state}>{(file) => (file ? <TopicBody key={id} file={topicFor(file, reader)} /> : <NotFound />)}</Loaded>
}

function TopicBody({ file }: { file: TopicFile }) {
  const t = useT()
  const lang = useLang()
  const info = topicTitle(file.id)
  const [params, setParams] = useSearchParams()
  const levels = file.levels.map((l) => l.level)
  const level = (parseLevelParam(params.get('level') ?? undefined) ?? levels[0]) as Level
  const page = file.levels.find((l) => l.level === level) ?? file.levels[0]
  const done = useProgress((s) => s.done[doneKey.topic(file.id, page.level)])
  const quizCount = page.sections.reduce((n, s) => n + s.quiz.length, 0)
  // A link such as #/topic/particles?level=N5#sec-3 (from a missed drill question) opens at that section.
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView()
  }, [hash, page.level])
  // An old link to a section that now has its place in another topic (the long pages were split).
  const moved = hash ? movedSection(file.id, page.level, decodeURIComponent(hash.slice(1))) : undefined
  if (moved) return <Navigate to={`/topic/${moved.topic}?level=${page.level}#${moved.section}`} replace />

  // The topics of the level in their order, for the one before and the one after.
  const reader = useSettings((s) => s.reader)
  const topics = topicsAt(page.level, reader)

  return (
    <div data-testid={`topic-${file.id}`}>
      <PageHeader title={<Name text={info.title} />} back="/learn" />
      <p className="-mt-3 mb-1">
        {/* The Japanese name; where Chinese writes it the same way (助詞), its reading alone. */}
        <Ja text={lang === 'zh-Hant' && stripFurigana(info.ja) === info.title.zhHant ? readingOf(info.ja) : info.ja} className="text-lg" />
      </p>
      <Loc text={info.summary} block className="measure mb-5 text-soft" />
      {levels.length > 1 && (
        <div className="mb-4">
          <Segmented<Level>
            label={t('topic.level')}
            value={page.level}
            onChange={(v) => setParams({ level: v }, { replace: true })}
            options={levels.map((l) => ({ value: l, label: l }))}
          />
        </div>
      )}
      {/* On a computer the contents sit in the sidebar. */}
      <SideSlot>
        <nav aria-label={t('topic.contents')} className="side-contents" data-testid="side-contents">
          <ol>
            {page.sections.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(s.id)?.scrollIntoView() }} >
                  {i + 1}. <Name text={s.title} />
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </SideSlot>
      <nav aria-label={t('topic.contents')} className="topic-contents lg:hidden">
        <ol className="sm:grid sm:grid-cols-2 sm:gap-x-8">
          {page.sections.map((s, i) => (
            <li key={s.id}>
              <a href={`#${s.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(s.id)?.scrollIntoView() }}>
                {i + 1}. <Name text={s.title} />
              </a>
            </li>
          ))}
        </ol>
      </nav>
      {page.sections.map((s, i) => (
        <section key={s.id} id={s.id} className="page-part scroll-mt-20">
          <h2>
            {i + 1}. <Name text={s.title} />
          </h2>
          <SectionBody section={s} level={page.level} />
        </section>
      ))}
      <LessonEnd
        practice={quizCount > 0 ? `/topic/${file.id}/drill/${page.level}` : undefined}
        label={t('conjLesson.start')}
        testid="topic-drill"
        about={
          quizCount > 0 && (
            <>
              <p>{t('topic.drillAbout', { n: Math.min(quizCount, TOPIC_ROUND), pct: Math.round(PASS_SHARE * 100) })}</p>
              {done && <p className="mt-1 font-semibold text-act">{done.score !== undefined ? t('topic.best', { n: done.score }) : t('topic.done')}</p>}
            </>
          )
        }
      />
      <StepNav
        level={page.level}
        step={`topic:${file.id}`}
        other={{
          ...around(topics, topics.findIndex((x) => x.id === file.id), (x) => ({ to: `/topic/${x.id}?level=${page.level}`, name: <Name text={x.title} /> })),
          labels: { prev: t('topic.prev'), next: t('topic.next') },
        }}
      />
    </div>
  )
}

export function TopicDrillPage() {
  const params = useParams()
  const id = parseTopicParam(params.id)
  const level = parseLevelParam(params.level)
  const state = useLoad(id, () => loadTopic(id!))
  if (!id || !level) return <NotFound />
  return <Loaded state={state}>{(file) => (file ? <TopicDrill key={`${id}-${level}`} whole={file} level={level} /> : <NotFound />)}</Loaded>
}

function TopicDrill({ whole, level }: { whole: TopicFile; level: Level }) {
  const t = useT()
  const reader = useSettings((s) => s.reader)
  const file = useMemo(() => topicFor(whole, reader), [whole, reader])
  const markDone = useProgress((s) => s.markDone)
  const [seed, setSeed] = useState(randomSeed)
  const voice = useCanListen()
  const voiceNow = useRef(voice)
  voiceNow.current = voice
  const questions = useMemo(() => {
    const rng = mulberry32(seed)
    // The numbers page also asks numbers, times, dates and prices by ear (with a Japanese voice).
    const heard = file.id === 'numbers' && typeAllowed('numbers', { off: new Set(useSettings.getState().offTypes as PracticeType[]), voice: voiceNow.current }) ? numberQuestions(level, HEARD_NUMBERS, rng) : []
    const base: Question[] = topicRound(file, level, memoryOf(useAsked.getState().map), rng, voiceNow.current, TOPIC_ROUND - heard.length)
    return newStart(heard.length ? mixTypes([...base, ...heard], rng) : base)
  }, [file, level, seed])
  const refs = useMemo(() => new Map(quizRefs(file, level).map((r) => [r.quiz.id, r])), [file, level])
  const info = topicTitle(file.id)
  const back = `/topic/${file.id}?level=${level}`
  const onComplete = useCallback(
    (correct: number, total: number) => {
      if (total > 0 && correct / total >= PASS_SHARE) markDone(doneKey.topic(file.id, level), Math.round((correct / total) * 100))
    },
    [file.id, level, markDone],
  )
  return (
    <div>
      <PageHeader title={<><Name text={info.title} />
            {t('quiz.sep')}
            {level}
          </>} back={back} />
      <Session
        key={seed}
        questions={questions}
        vocab={EMPTY}
        grammar={EMPTY}
        mode="practice"
        level={level}
        exitTo={back}
        onRestart={() => setSeed(randomSeed())}
        lesson={{ end: (passed) => ({ finished: passed }), next: <NextStep level={level} step={`topic:${file.id}`} back={back} /> }}
        onComplete={onComplete}
        renderMissed={(id) => {
          const r = refs.get(id)
          return r ? <QuizRow quiz={r.quiz} to={`${back}#${r.section.id}`} title={<Name text={r.section.title} />} /> : null
        }}
      />
      <p className="mt-6 text-soft">{t('topic.drillPass', { pct: Math.round(PASS_SHARE * 100) })}</p>
    </div>
  )
}
