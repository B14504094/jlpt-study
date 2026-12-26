/** Reading (読解, 文章の文法) and listening (聴解) practice pages. */
import { useMemo, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { levelInfo, levelOfId, loadMore, loadSkills, parseLevelParam, useLoad, type LevelOutline, type SkillData } from '../data/index.ts'

/** What the lists need: the level outline or the full reading and listening files. */
type SkillLists = Pick<LevelOutline, 'level' | 'reading' | 'listening'>
import { LISTENING_FORMATS, MANIFEST_READING, type Cloze, type Level, type ListeningFormat, type ListeningItem, type ManifestReading, type ReadingPassage, type TextSet } from '../data/schema.ts'
import { useLang, useT, type Key } from '../i18n/index.ts'
import { itemPassed } from '../lib/path.ts'
import { chosenText, reportable } from '../lib/reports.ts'
import { ReportButton } from '../components/report.tsx'
import { listeningQuestion, passageQuestions, passageView, clozeQuestions } from '../lib/reading.ts'
import { useResumable } from '../lib/resume.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import { moreSet, seenTexts } from '../lib/seenTexts.ts'
import type { McQuestion, PassageView } from '../lib/types.ts'
import { useAsked, useSeen } from '../store/asked.ts'
import { useProgress } from '../store/progress.ts'
import { Ja } from '../components/Ja.tsx'
import { LangText, Loc, Name } from '../components/Loc.tsx'
import { Reason, Verdict } from '../components/Feedback.tsx'
import { McView, passageBlanks } from '../components/questions.tsx'
import { PassageBlock } from '../components/reading.tsx'
import { Button, DoneMark, EmptyState, ListRow, PageHeader, btn } from '../components/ui.tsx'
import { Loaded, NotFound } from './common.tsx'
import { StepNav } from './StepNav.tsx'

type Skill = 'reading' | 'listening'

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
    <ul className="rows">
      {entries.map((e, i) => {
        const d = done[e.id]
        return (
          <li key={e.id}>
            <ListRow
              to={e.to}
              data-testid={`entry-${e.id}`}
              right={
                <>
                  {d?.score !== undefined && <span className="text-xs tabular-nums text-soft">{t('skills.score', { n: d.score })}</span>}
                  {itemPassed(d) && <DoneMark />}
                </>
              }
            >
              <span className="mr-3 inline-block min-w-5 tabular-nums text-soft">{i + 1}</span>
              <Name text={e.title} className="font-semibold" />
            </ListRow>
          </li>
        )
      })}
    </ul>
  )
}

/** Links to every reading or listening format of a level (used on the level page). */
export function SkillFormats({ data, skill }: { data: SkillLists; skill: Skill }) {
  const t = useT()
  const done = useProgress((s) => s.done)
  const formats =
    skill === 'reading'
      ? MANIFEST_READING.map((f) => ({ f, entries: readingEntries(data, f) }))
      : LISTENING_FORMATS.map((f) => ({ f, entries: listeningEntries(data, f) }))
  return (
    <ul className="rows">
      {formats
        .filter((x) => x.entries.length > 0)
        .map(({ f, entries }) => {
          const n = entries.filter((e) => done[e.id]).length
          return (
            <li key={f}>
              <ListRow
                to={`/level/${data.level}/${skill}/${f}`}
                data-testid={`${skill}-${f}`}
                sub={t(`${skill}.format.${f}.about` as Key)}
                right={<span className="shrink-0 text-xs tabular-nums text-soft">{t('level.lessonProgress', { n, m: entries.length })}</span>}
              >
                <span className="font-semibold">{t(`${skill}.format.${f}` as Key)}</span>
              </ListRow>
            </li>
          )
        })}
    </ul>
  )
}

const isFormat = (skill: Skill, format: string) => ((skill === 'reading' ? MANIFEST_READING : LISTENING_FORMATS) as readonly string[]).includes(format)
/** Whether there is extra practice of this kind (counted in the manifest: no file is loaded to know it). */
const hasMore = (level: Level, skill: Skill, format: string) => !!(levelInfo(level).more?.[skill] as Record<string, number> | undefined)?.[format]

export const ReadingListPage = () => <SkillListPage skill="reading" />
export const ListeningListPage = () => <SkillListPage skill="listening" />

function SkillListPage({ skill }: { skill: Skill }) {
  const t = useT()
  const params = useParams()
  const level = parseLevelParam(params.level)
  const format = params.format ?? ''
  const valid = isFormat(skill, format)
  const state = useLoad(level, () => loadSkills(level!))
  if (!level || !valid) return <NotFound />
  return (
    <div>
      <PageHeader title={`${t(`${skill}.format.${format}` as Key)}${t('quiz.sep')}${level}`} back={`/level/${level}?tab=${skill}`} />
      <p className="measure -mt-3 mb-4 text-soft">
        {t(`${skill}.format.${format}.about` as Key)}
        {skill === 'listening' && <> {t('listen.ttsNote')}</>}
      </p>
      <Loaded state={state}>
        {(data) => {
          const entries = skill === 'reading' ? readingEntries(data, format as ManifestReading) : listeningEntries(data, format as ListeningFormat)
          return entries.length ? (
            <>
              <EntryList entries={entries} />
              {hasMore(level, skill, format) && (
                <Link to={`/level/${level}/${skill}/${format}/more`} className={btn('secondary', 'mt-6 w-full sm:w-auto')} data-testid="more-set">
                  {t('skills.more')}
                </Link>
              )}
              <StepNav level={level} step={`${skill}:${format}`} />
            </>
          ) : (
            <EmptyState>{t('common.comingSoon')}</EmptyState>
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
  const text = data.reading?.passages.find((p) => p.id === id) ?? data.reading?.cloze.find((c) => c.id === id)
  if (!text) return <NotFound />
  const format = formatOf(text)
  const list = readingEntries(data, format)
  const next = list[list.findIndex((e) => e.id === id) + 1]
  const back = `/level/${data.level}/reading/${format}`
  return (
    <ReadingText
      level={data.level}
      text={text}
      header={<PageHeader title={t(`reading.format.${format}` as Key)} back={back} />}
      onScore={(right, total) => markDone(id, Math.round((right / total) * 100))}
      after={(again) => (
        <>
          <NextText next={next} back={back} testid="reading-next" />
          <Button variant="secondary" onClick={again}>
            {t('practice.summary.again')}
          </Button>
        </>
      )}
    />
  )
}

/** After an answer: the next text of the list, or back to the list. */
function NextText({ next, back, testid }: { next: Entry | undefined; back: string; testid: string }) {
  const t = useT()
  return next ? (
    <Link to={next.to} className={btn('primary')} data-testid={testid}>
      {t('common.next')}
    </Link>
  ) : (
    <Link to={back} className={btn('primary')}>
      {t('practice.summary.done')}
    </Link>
  )
}

interface TextRun {
  level: Level
  header: ReactNode
  /** Right answers of how many, once it is answered. */
  onScore: (right: number, total: number) => void
  /** The buttons after the answer; `again` starts the same text again. */
  after: (again: () => void) => ReactNode
  /** Above those buttons: the score of the whole set. */
  sum?: ReactNode
}

const formatOf = (text: ReadingPassage | Cloze): ManifestReading => ('blanks' in text ? 'cloze' : text.format)

/** One reading text with its questions. */
function ReadingText({ level, text, header, onScore, after, sum }: TextRun & { text: ReadingPassage | Cloze }) {
  const t = useT()
  const touchDay = useProgress((s) => s.touchDay)
  const [passage, cloze] = 'blanks' in text ? [undefined, text] : [text, undefined]
  useSeen(text.id)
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
  if (!view) return <NotFound />
  const correct = questions.filter((q, i) => answers[i] === q.answer).length

  return (
    <div data-testid="reading-page">
      {header}
      <PassageBlock passage={view} blanks={passageBlanks(questions, checked)} translation={checked} />
      {passage && (
        <details className="more mb-4">
          <summary>{t('reading.glossary', { n: passage.glossary.length })}</summary>
          <dl className="grid grid-cols-[minmax(5.5rem,8rem)_1fr] items-baseline gap-x-3 gap-y-1.5 pb-3">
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
          // The text above ends with a line of its own: no second one straight below it.
          <section key={q.qid} className={i > 0 || passage ? 'border-t border-line pt-5' : ''}>
            <p className="mb-1 text-sm font-semibold text-soft">{t('checkpoint.q', { a: i + 1, b: questions.length })}</p>
            <McView
              q={{ ...q, passage: undefined }}
              numberKeys={false}
              compact
              selected={answers[i]}
              revealed={checked}
              locked={checked}
              onSelect={(n) => setAnswers((a) => a.map((x, k) => (k === i ? n : x)))}
            />
            {checked && q.explain && <Reason text={q.explain} />}
            <ReportButton question={reportable(q)} chosen={chosenText(q, answers[i])} />
          </section>
        ))}
      </div>
      {/* Always mounted so screen readers announce the score when it appears. */}
      <p role="status" className="sr-only">
        {checked ? t('practice.summary.score', { correct, total: questions.length }) : ''}
      </p>
      {!checked ? (
        <Button
          className="mt-5 w-full sm:w-auto sm:min-w-52"
          disabled={answers.some((a) => a === null)}
          data-testid="reading-check"
          onClick={() => {
            setChecked(true)
            onScore(correct, questions.length)
            useProgress.getState().studied(level)
            touchDay()
          }}
        >
          {t('skills.check')}
        </Button>
      ) : (
        <div className="mt-8 border-t border-line pt-6">
          <p className="text-title font-bold" data-testid="reading-score">
            {t('practice.summary.score', { correct, total: questions.length })}
          </p>
          {sum}
          <div className="actions">
            {after(() => {
              setSeed(randomSeed())
              setChecked(false)
              setAnswers(questions.map(() => null))
              window.scrollTo(0, 0)
            })}
          </div>
        </div>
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
  const item = data.listening.find((i) => i.id === id)
  if (!item) return <NotFound />
  const list = listeningEntries(data, item.format)
  const next = list[list.findIndex((e) => e.id === id) + 1]
  const back = `/level/${data.level}/listening/${item.format}`
  return (
    <ListeningText
      level={data.level}
      item={item}
      header={<PageHeader title={t(`listening.format.${item.format}` as Key)} back={back} />}
      onScore={(right) => markDone(id, right ? 100 : 0)}
      after={(again) => (
        <>
          <NextText next={next} back={back} testid="listening-next" />
          <Button variant="secondary" onClick={again}>
            {t('practice.summary.again')}
          </Button>
        </>
      )}
    />
  )
}

/** One recording with its question. */
function ListeningText({ level, item, header, onScore, after, sum }: TextRun & { item: ListeningItem }) {
  const t = useT()
  const touchDay = useProgress((s) => s.touchDay)
  const lang = useLang()
  useSeen(item.id)
  const q = useMemo(() => listeningQuestion(item), [item])
  const [selected, setSelected] = useState<number | null>(null)
  const revealed = selected !== null

  return (
    <div data-testid="listening-page">
      {header}
      <Name text={item.title} block className="mb-3 font-semibold" />
      <McView
        q={q}
        selected={selected}
        revealed={revealed}
        onSelect={(n) => {
          setSelected(n)
          onScore(n === q.answer ? 1 : 0, 1)
          useProgress.getState().studied(level)
          touchDay()
        }}
      />
      <p role="status" className="sr-only">
        {revealed ? t(selected === q.answer ? 'practice.correct' : 'practice.wrong') : ''}
      </p>
      {revealed && (
        <div className="feedback mt-5" data-testid="feedback">
          <Verdict outcome={selected === q.answer} />
          <Reason text={item.explain}>
            <Loc text={item.translation} block className="measure whitespace-pre-line text-soft" />
          </Reason>
          {sum}
          <div className="actions">{after(() => setSelected(null))}</div>
        </div>
      )}
      <ReportButton question={reportable(q)} chosen={chosenText(q, selected)} />
      {!revealed && <p className="mt-2 text-xs text-soft"><LangText lang={lang}>{t('listen.hint')}</LangText></p>}
    </div>
  )
}

// ---------- 再練一組: texts beside those of the study path ----------

export const MoreReadingPage = () => <MorePage skill="reading" />
export const MoreListeningPage = () => <MorePage skill="listening" />

/** How many texts make a set. */
const SET_SIZE: Record<Skill, Partial<Record<string, number>>> = {
  reading: { short: 2 },
  listening: { task: 3, point: 3, summary: 3, utterance: 4, quick: 5, integrated: 2 },
}

type AnyText = ReadingPassage | Cloze | ListeningItem
const textsOf = (d: TextSet, skill: Skill, format: string): AnyText[] =>
  skill === 'listening' ? d.items.filter((i) => i.format === format) : format === 'cloze' ? d.cloze : d.passages.filter((p) => p.format === format)

function MorePage({ skill }: { skill: Skill }) {
  const params = useParams()
  const level = parseLevelParam(params.level)
  const format = params.format ?? ''
  const valid = level && hasMore(level, skill, format) ? level : undefined
  const state = useLoad(valid && `${level}:${skill}:${format}`, () => Promise.all([loadMore(level!), loadSkills(level!)]))
  if (!valid) return <NotFound />
  return (
    <Loaded state={state}>
      {([more, path]) =>
        more ? (
          <MoreRun
            key={`${level}:${skill}:${format}`}
            level={valid}
            skill={skill}
            format={format}
            more={textsOf(more, skill, format)}
            path={textsOf({ passages: path.reading?.passages ?? [], cloze: path.reading?.cloze ?? [], items: path.listening }, skill, format)}
          />
        ) : (
          <NotFound />
        )
      }
    </Loaded>
  )
}

interface MoreSet {
  ids: string[]
  at: number
  /** Right answers and questions, text by text. */
  scores: [right: number, total: number][]
}

/**
 * A set of texts one after another: those never met first, then those met longest ago (lib/seenTexts.ts). They are no
 * steps of the study path, so nothing is marked as finished.
 */
function MoreRun({ level, skill, format, more, path }: { level: Level; skill: Skill; format: string; more: AnyText[]; path: AnyText[] }) {
  const t = useT()
  const newSet = (last: string[] = []): MoreSet => ({
    ids: moreSet(more, path, SET_SIZE[skill][format] ?? 1, seenTexts(useAsked.getState().texts, useProgress.getState().done), mulberry32(randomSeed()), last),
    at: 0,
    scores: [],
  })
  const [first] = useState(newSet)
  const [set, setSet] = useResumable<MoreSet>('set', first)
  const text = [...more, ...path].find((x) => x.id === set.ids[set.at])
  if (!text) return <NotFound />
  const back = `/level/${level}/${skill}/${format}`
  const last = set.at === set.ids.length - 1
  const go = (s: MoreSet) => {
    setSet(s)
    window.scrollTo(0, 0)
  }
  const add = (i: number) => set.scores.reduce((n, s) => n + s[i], 0)
  const run: TextRun = {
    level,
    header: (
      <PageHeader
        title={t(`${skill}.format.${format}` as Key)}
        back={back}
        right={
          set.ids.length > 1 && (
            <span className="shrink-0 text-sm tabular-nums text-soft" data-testid="set-at">
              {t('practice.progress', { a: set.at + 1, b: set.ids.length })}
            </span>
          )
        }
      />
    ),
    // (By its place in the set: after a reload the same text is asked again, and counts once.)
    onScore: (right, total) => setSet({ ...set, scores: [...set.scores.slice(0, set.at), [right, total]] }),
    sum: last && set.ids.length > 1 && set.scores.length === set.ids.length && (
      <p className="mt-3 text-soft" data-testid="set-score">
        {t('skills.setScore', { correct: add(0), total: add(1) })}
      </p>
    ),
    after: () =>
      last ? (
        <>
          <Button onClick={() => go(newSet(set.ids))} data-testid="more-again">
            {t('skills.more')}
          </Button>
          <Link to={back} className={btn('secondary')}>
            {t('practice.summary.done')}
          </Link>
        </>
      ) : (
        <Button onClick={() => go({ ...set, at: set.at + 1 })} data-testid="more-next">
          {t('common.next')}
        </Button>
      ),
  }
  const key = `${text.id}-${set.at}`
  return 'script' in text ? <ListeningText key={key} item={text} {...run} /> : <ReadingText key={key} text={text} {...run} />
}
