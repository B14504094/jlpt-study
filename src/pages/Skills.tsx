/** Reading (読解, 文章の文法) and listening (聴解) practice pages. */
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { levelOfId, loadSkills, parseLevelParam, useLoad, type LevelOutline, type SkillData } from '../data/index.ts'

/** What the lists need: the level outline or the full reading and listening files. */
type SkillLists = Pick<LevelOutline, 'level' | 'reading' | 'listening'>
import { LISTENING_FORMATS, MANIFEST_READING, type ListeningFormat, type ManifestReading } from '../data/schema.ts'
import { useLang, useT, type Key } from '../i18n/index.ts'
import { itemPassed } from '../lib/path.ts'
import { chosenText, reportable } from '../lib/reports.ts'
import { ReportButton } from '../components/report.tsx'
import { listeningQuestion, passageQuestions, passageView, clozeQuestions } from '../lib/reading.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import type { McQuestion, PassageView } from '../lib/types.ts'
import { useProgress } from '../store/progress.ts'
import { CheckIcon, ChevronRight } from '../components/icons.tsx'
import { Ja } from '../components/Ja.tsx'
import { LangText, Loc, Name } from '../components/Loc.tsx'
import { McView } from '../components/questions.tsx'
import { PassageBlock } from '../components/reading.tsx'
import { Button, Card, PageHeader, btn } from '../components/ui.tsx'
import { Loaded, NotFound } from './common.tsx'

interface Entry {
  id: string
  title: { en: string; zhHant: string }
  to: string
}

function readingEntries(data: SkillLists, format: ManifestReading): Entry[] {
  const r = data.reading
  if (!r) return []
  const list = format === 'cloze' ? r.cloze : r.passages.filter((p) => p.format === format)
  return list.map((p) => ({ id: p.id, title: p.title, to: `/reading/${p.id}` }))
}

function listeningEntries(data: SkillLists, format: ListeningFormat): Entry[] {
  return data.listening.filter((i) => i.format === format).map((i) => ({ id: i.id, title: i.title, to: `/listening/${i.id}` }))
}

function EntryList({ entries }: { entries: Entry[] }) {
  const t = useT()
  const done = useProgress((s) => s.done)
  return (
    <div className="grid gap-2">
      {entries.map((e, i) => {
        const d = done[e.id]
        const passed = itemPassed(d)
        return (
          <Link
            key={e.id}
            to={e.to}
            data-testid={`entry-${e.id}`}
            className="flex items-center gap-3 rounded-2xl surface p-3.5 hover:border-indigo-300 dark:hover:border-indigo-700"
          >
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${
                passed ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
              }`}
            >
              {passed ? (
                <>
                  <CheckIcon />
                  <span className="sr-only">{t('common.done')}</span>
                </>
              ) : (
                i + 1
              )}
            </span>
            <Name text={e.title} className="min-w-0 flex-1 font-semibold" />
            {d?.score !== undefined && <span className="text-xs tabular-nums text-slate-600 dark:text-slate-400">{t('skills.score', { n: d.score })}</span>}
            <ChevronRight className="shrink-0 text-slate-400" />
          </Link>
        )
      })}
    </div>
  )
}

/** Links to every reading or listening format of a level (used on the level page). */
export function SkillFormats({ data, skill }: { data: SkillLists; skill: 'reading' | 'listening' }) {
  const t = useT()
  const done = useProgress((s) => s.done)
  const formats =
    skill === 'reading'
      ? MANIFEST_READING.map((f) => ({ f, entries: readingEntries(data, f) }))
      : LISTENING_FORMATS.map((f) => ({ f, entries: listeningEntries(data, f) }))
  return (
    <div className="grid gap-2">
      {formats
        .filter((x) => x.entries.length > 0)
        .map(({ f, entries }) => {
          const n = entries.filter((e) => done[e.id]).length
          return (
            <Link
              key={f}
              to={`/level/${data.level}/${skill}/${f}`}
              data-testid={`${skill}-${f}`}
              className="flex items-center gap-3 rounded-2xl surface p-3.5 hover:border-indigo-300 dark:hover:border-indigo-700"
            >
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{t(`${skill}.format.${f}` as Key)}</div>
                <div className="text-sm text-slate-600 dark:text-slate-400">{t(`${skill}.format.${f}.about` as Key)}</div>
              </div>
              <span className="shrink-0 text-xs tabular-nums text-slate-600 dark:text-slate-400">{t('level.lessonProgress', { n, m: entries.length })}</span>
              <ChevronRight className="shrink-0 text-slate-400" />
            </Link>
          )
        })}
    </div>
  )
}

export function SkillListPage({ skill }: { skill: 'reading' | 'listening' }) {
  const t = useT()
  const params = useParams()
  const level = parseLevelParam(params.level)
  const format = params.format ?? ''
  const valid = skill === 'reading' ? (MANIFEST_READING as readonly string[]).includes(format) : (LISTENING_FORMATS as readonly string[]).includes(format)
  const state = useLoad(level, () => loadSkills(level!))
  if (!level || !valid) return <NotFound />
  return (
    <div>
      <PageHeader title={`${t(`${skill}.format.${format}` as Key)} · ${level}`} back={`/level/${level}?tab=${skill}`} />
      <p className="-mt-1 mb-4 text-sm text-slate-600 dark:text-slate-300">{t(`${skill}.format.${format}.about` as Key)}</p>
      {skill === 'listening' && <p className="mb-4 text-sm text-slate-600 dark:text-slate-400">{t('listen.ttsNote')}</p>}
      <Loaded state={state}>
        {(data) => {
          const entries = skill === 'reading' ? readingEntries(data, format as ManifestReading) : listeningEntries(data, format as ListeningFormat)
          return entries.length ? (
            <EntryList entries={entries} />
          ) : (
            <Card className="text-center">
              <p className="py-6 text-slate-600 dark:text-slate-300">{t('common.comingSoon')}</p>
            </Card>
          )
        }}
      </Loaded>
    </div>
  )
}

// ---------- one reading passage ----------

export function ReadingPage() {
  const id = useParams().id ?? ''
  const valid = /^n[1-5]-(rd|cz)-\d{3}$/.test(id)
  const state = useLoad(valid ? levelOfId(id) : undefined, () => loadSkills(levelOfId(id)))
  if (!valid) return <NotFound />
  return <Loaded state={state}>{(data) => <ReadingRun key={id} data={data} id={id} />}</Loaded>
}

function ReadingRun({ data, id }: { data: SkillData; id: string }) {
  const t = useT()
  const markDone = useProgress((s) => s.markDone)
  const touchDay = useProgress((s) => s.touchDay)
  const passage = data.reading?.passages.find((p) => p.id === id)
  const cloze = data.reading?.cloze.find((c) => c.id === id)
  const format: ManifestReading | undefined = passage ? passage.format : cloze ? 'cloze' : undefined
  // The options are shuffled; the seed stays the same while one run is open and changes when the learner practises again.
  const [seed, setSeed] = useState(randomSeed)
  const { view, questions } = useMemo((): { view?: PassageView; questions: McQuestion[] } => {
    const rng = mulberry32(seed)
    if (passage) return { view: passageView(passage), questions: passageQuestions(passage, rng) }
    if (cloze) {
      const qs = clozeQuestions(cloze, rng)
      return { view: qs[0]?.passage, questions: qs }
    }
    return { questions: [] }
  }, [passage, cloze, seed])
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null))
  const [checked, setChecked] = useState(false)
  if (!view || !format) return <NotFound />

  const list = readingEntries(data, format)
  const next = list[list.findIndex((e) => e.id === id) + 1]
  const correct = questions.filter((q, i) => answers[i] === q.answer).length
  const back = `/level/${data.level}/reading/${format}`

  return (
    <div data-testid="reading-page">
      <PageHeader title={t(`reading.format.${format}` as Key)} back={back} />
      <PassageBlock passage={view} translation={checked} />
      {passage && (
        <details className="mb-4 rounded-2xl surface text-sm">
          <summary className="cursor-pointer px-4 py-3 font-semibold">{t('reading.glossary', { n: passage.glossary.length })}</summary>
          <dl className="grid grid-cols-[minmax(5.5rem,8rem)_1fr] items-baseline gap-x-3 gap-y-1.5 px-4 pb-3">
            {passage.glossary.map((g, i) => (
              <div key={i} className="contents">
                <dt>
                  <Ja text={g.ja} className="text-base" />
                </dt>
                <dd>
                  <Loc text={g.meaning} />
                </dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <div className="grid gap-5">
        {questions.map((q, i) => (
          <Card key={q.qid}>
            <p className="mb-1 text-sm font-semibold text-slate-600 dark:text-slate-400">{t('checkpoint.q', { a: i + 1, b: questions.length })}</p>
            <McView
              q={{ ...q, passage: undefined }}
              numberKeys={false}
              selected={answers[i]}
              revealed={checked}
              locked={checked}
              onSelect={(n) => setAnswers((a) => a.map((x, k) => (k === i ? n : x)))}
            />
            {checked && q.explain && <Loc text={q.explain} block className="mt-3 text-sm leading-relaxed" />}
            <ReportButton question={reportable(q)} chosen={chosenText(q, answers[i])} />
          </Card>
        ))}
      </div>
      {/* Always mounted so screen readers announce the score when it appears. */}
      <p role="status" className="sr-only">
        {checked ? t('practice.summary.score', { correct, total: questions.length }) : ''}
      </p>
      {!checked ? (
        <Button
          className="mt-5 w-full"
          disabled={answers.some((a) => a === null)}
          data-testid="reading-check"
          onClick={() => {
            setChecked(true)
            markDone(id, Math.round((correct / questions.length) * 100))
            touchDay()
          }}
        >
          {t('skills.check')}
        </Button>
      ) : (
        <Card className="mt-5 text-center" >
          <p className="text-lg font-semibold" data-testid="reading-score">
            {t('practice.summary.score', { correct, total: questions.length })}
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {next ? (
              <Link to={next.to} className={btn('primary')} data-testid="reading-next">
                {t('common.next')}
              </Link>
            ) : (
              <Link to={back} className={btn('primary')}>
                {t('practice.summary.done')}
              </Link>
            )}
            <Button
              variant="secondary"
              onClick={() => {
                setSeed(randomSeed())
                setChecked(false)
                setAnswers(questions.map(() => null))
                window.scrollTo(0, 0)
              }}
            >
              {t('practice.summary.again')}
            </Button>
          </div>
        </Card>
      )}
    </div>
  )
}

// ---------- one listening item ----------

export function ListeningPage() {
  const id = useParams().id ?? ''
  const valid = /^n[1-5]-ls-\d{3}$/.test(id)
  const state = useLoad(valid ? levelOfId(id) : undefined, () => loadSkills(levelOfId(id)))
  if (!valid) return <NotFound />
  return <Loaded state={state}>{(data) => <ListeningRun key={id} data={data} id={id} />}</Loaded>
}

function ListeningRun({ data, id }: { data: SkillData; id: string }) {
  const t = useT()
  const markDone = useProgress((s) => s.markDone)
  const touchDay = useProgress((s) => s.touchDay)
  const lang = useLang()
  const item = data.listening.find((i) => i.id === id)
  const q = useMemo(() => (item ? listeningQuestion(item) : undefined), [item])
  const [selected, setSelected] = useState<number | null>(null)
  if (!item || !q) return <NotFound />
  const revealed = selected !== null
  const list = listeningEntries(data, item.format)
  const next = list[list.findIndex((e) => e.id === id) + 1]
  const back = `/level/${data.level}/listening/${item.format}`

  return (
    <div data-testid="listening-page">
      <PageHeader title={t(`listening.format.${item.format}` as Key)} back={back} />
      <Name text={item.title} block className="mb-3 font-semibold" />
      <McView
        q={q}
        selected={selected}
        revealed={revealed}
        onSelect={(n) => {
          setSelected(n)
          markDone(id, n === q.answer ? 100 : 0)
          touchDay()
        }}
      />
      <p role="status" className="sr-only">
        {revealed ? t(selected === q.answer ? 'practice.correct' : 'practice.wrong') : ''}
      </p>
      {revealed && (
        <div className={`mt-5 rounded-2xl p-4 ${selected === q.answer ? 'bg-emerald-50 dark:bg-emerald-950' : 'bg-rose-50 dark:bg-rose-950'}`} data-testid="feedback">
          <p className="text-lg font-bold">{t(selected === q.answer ? 'practice.correct' : 'practice.wrong')}</p>
          <Loc text={item.explain} block className="mt-2 text-sm leading-relaxed" />
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer font-semibold">{t('listen.translation')}</summary>
            <Loc text={item.translation} block className="mt-2 whitespace-pre-line leading-relaxed" />
          </details>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {next ? (
              <Link to={next.to} className={btn('primary')} data-testid="listening-next">
                {t('common.next')}
              </Link>
            ) : (
              <Link to={back} className={btn('primary')}>
                {t('practice.summary.done')}
              </Link>
            )}
            <Button variant="secondary" onClick={() => setSelected(null)}>
              {t('practice.summary.again')}
            </Button>
          </div>
        </div>
      )}
      <ReportButton question={reportable(q)} chosen={chosenText(q, selected)} />
      {!revealed && <p className="mt-4 rounded-xl bg-slate-100 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300"><LangText lang={lang}>{t('listen.hint')}</LangText></p>}
    </div>
  )
}
