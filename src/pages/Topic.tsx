import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router'
import { loadTopic, parseLevelParam, parseTopicParam, topicIndex, useLoad } from '../data/index.ts'
import type { Level, TopicFile, TopicId } from '../data/schema.ts'
import { movedSection } from '../data/topicSplits.ts'
import { useT } from '../i18n/index.ts'
import { PASS_SHARE, doneKey } from '../lib/path.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { buildTopicSession, quizRefs } from '../lib/topicDrill.ts'
import { numberQuestions } from '../lib/practiceSession.ts'
import { mixTypes, typeAllowed, type PracticeType } from '../lib/practiceTypes.ts'
import { useJapaneseVoice } from '../lib/speech.ts'
import type { Question } from '../lib/types.ts'
import { useSettings } from '../store/settings.ts'
import { useProgress } from '../store/progress.ts'
import { CheckIcon } from '../components/icons.tsx'
import { Ja } from '../components/Ja.tsx'
import { Loc, Name } from '../components/Loc.tsx'
import { Session } from '../components/Session.tsx'
import { QuizRow, SectionBody } from '../components/study.tsx'
import { RailSlot, SideBox, SideSlot } from '../components/Shell.tsx'
import { Card, Chip, PageHeader, Segmented, btn } from '../components/ui.tsx'
import { Loaded, NotFound } from './common.tsx'

const EMPTY = new Map()

export function topicTitle(id: TopicId) {
  return topicIndex.find((t) => t.id === id)!
}

export function TopicPage() {
  const id = parseTopicParam(useParams().id)
  const state = useLoad(id, () => loadTopic(id!))
  if (!id) return <NotFound />
  return <Loaded state={state}>{(file) => (file ? <TopicBody key={id} file={file} /> : <NotFound />)}</Loaded>
}

function TopicBody({ file }: { file: TopicFile }) {
  const t = useT()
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

  const drill = quizCount > 0 && (
    <Card className="mt-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold">{t('topic.drill', { level: page.level })}</h2>
        {done && (
          <Chip className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            <CheckIcon /> {done.score !== undefined ? t('topic.best', { n: done.score }) : t('topic.done')}
          </Chip>
        )}
      </div>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t('topic.drillAbout', { n: quizCount, pct: Math.round(PASS_SHARE * 100) })}</p>
      <Link to={`/topic/${file.id}/drill/${page.level}`} className={btn('primary', 'mt-3 w-full')} data-testid="topic-drill">
        {t('common.start')}
      </Link>
    </Card>
  )

  return (
    <div data-testid={`topic-${file.id}`}>
      <PageHeader title={<Name text={info.title} />} back="/learn" />
      <p className="-mt-2 mb-1">
        <Ja text={info.ja} className="text-lg" />
      </p>
      <Loc text={info.summary} block className="measure mb-4 text-sm text-slate-600 dark:text-slate-300" />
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
        <SideBox title={t('topic.contents')} testid="side-contents">
          <ol className="grid gap-0.5 text-sm">
            {page.sections.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(s.id)?.scrollIntoView() }} className="block rounded-md px-1.5 py-1 hover:bg-slate-100 dark:hover:bg-slate-800">
                  {i + 1}. <Name text={s.title} />
                </a>
              </li>
            ))}
          </ol>
        </SideBox>
      </SideSlot>
      <RailSlot>
        <SideBox title={t('shell.related')} testid="rail-related">
          <ul className="grid gap-0.5 text-sm">
            {topicIndex
              .filter((x) => x.group === info.group && x.id !== file.id)
              .map((x) => (
                <li key={x.id}>
                  <Link to={`/topic/${x.id}`} className="block rounded-md px-1.5 py-1 hover:bg-slate-100 dark:hover:bg-slate-800">
                    <Name text={x.title} />
                  </Link>
                </li>
              ))}
          </ul>
        </SideBox>
      </RailSlot>
      <nav aria-label={t('topic.contents')} className="mb-4 rounded-2xl surface p-3 lg:hidden">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">{t('topic.contents')}</p>
        <ol className="grid gap-0.5 text-sm sm:grid-cols-2">
          {page.sections.map((s, i) => (
            <li key={s.id}>
              <a href={`#${s.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(s.id)?.scrollIntoView() }} className="text-indigo-600 hover:underline dark:text-indigo-400">
                {i + 1}. <Name text={s.title} />
              </a>
            </li>
          ))}
        </ol>
      </nav>
      {page.sections.map((s, i) => (
        <section key={s.id} id={s.id} className="mb-8 scroll-mt-20">
          <h2 className="mb-2 text-lg font-bold">
            {i + 1}. <Name text={s.title} />
          </h2>
          <SectionBody section={s} level={page.level} />
        </section>
      ))}
      {drill}
    </div>
  )
}

export function TopicDrillPage() {
  const params = useParams()
  const id = parseTopicParam(params.id)
  const level = parseLevelParam(params.level)
  const state = useLoad(id, () => loadTopic(id!))
  if (!id || !level) return <NotFound />
  return <Loaded state={state}>{(file) => (file ? <TopicDrill key={`${id}-${level}`} file={file} level={level} /> : <NotFound />)}</Loaded>
}

function TopicDrill({ file, level }: { file: TopicFile; level: Level }) {
  const t = useT()
  const markDone = useProgress((s) => s.markDone)
  const [seed, setSeed] = useState(randomSeed)
  const voice = useJapaneseVoice()
  const voiceNow = useRef(voice)
  voiceNow.current = voice
  const questions = useMemo(() => {
    const rng = mulberry32(seed)
    const base: Question[] = buildTopicSession(file, level, rng)
    // The numbers page also asks numbers, times, dates and prices by ear (with a Japanese voice).
    if (file.id !== 'numbers' || !typeAllowed('numbers', { off: new Set(useSettings.getState().offTypes as PracticeType[]), voice: voiceNow.current })) return base
    return mixTypes([...base, ...numberQuestions(level, 4, rng)], rng)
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
      <PageHeader title={<><Name text={info.title} /> · {level}</>} back={back} />
      <Session
        key={seed}
        questions={questions}
        vocab={EMPTY}
        grammar={EMPTY}
        mode="practice"
        exitTo={back}
        onRestart={() => setSeed(randomSeed())}
        onComplete={onComplete}
        renderMissed={(id) => {
          const r = refs.get(id)
          return r ? <QuizRow quiz={r.quiz} to={`${back}#${r.section.id}`} title={<Name text={r.section.title} />} /> : null
        }}
      />
      <p className="mt-4 text-center text-sm text-slate-600 dark:text-slate-400">{t('topic.drillPass', { pct: Math.round(PASS_SHARE * 100) })}</p>
    </div>
  )
}
