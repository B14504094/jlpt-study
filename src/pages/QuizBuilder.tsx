import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { availableLevels, levelInfo, loadOutline, parseLevelParam, topicsAt, useLoad, vocabLessonOrder, type LevelOutline } from '../data/index.ts'
import { useQuizContent } from '../data/quizContent.ts'
import { LISTENING_FORMATS, READING_FORMATS, type Level, type PathStep, type TopicId } from '../data/schema.ts'
import { num, useLang, useT, type Key } from '../i18n/index.ts'
import {
  MAX_COUNT,
  MAX_MINUTES,
  NEEDS_VOICE,
  PERSONAL,
  QTYPES,
  SECONDS_CHOICES,
  SOURCE_KINDS,
  TYPED,
  asCount,
  conjFormsAt,
  conjLessonIn,
  freezePersonal,
  parseSource,
  practiceKindOf,
  sourceKey,
  sourceTypes,
  typesForMode,
  type QType,
  type QuizConfig,
  type SourceKind,
} from '../lib/customQuiz.ts'
import { stripFurigana } from '../lib/furigana.ts'
import { isJlptType, type TypeScope } from '../lib/jlptFormat.ts'
import { stepProgress, stepState, type PathInput } from '../lib/path.ts'
import { effectiveOff } from '../lib/practiceTypes.ts'
import { allSlots, quizDeck, suggestedTime } from '../lib/quizDeck.ts'
import { ranges, sourceSummary } from '../lib/quizSummary.ts'
import { readerPath, type Reader } from '../lib/readerPath.ts'
import { randomSeed } from '../lib/rng.ts'
import { useResumable } from '../lib/resume.ts'
import { useJapaneseVoice } from '../lib/speech.ts'
import { useProgress } from '../store/progress.ts'
import { useQuizRuns } from '../store/quizRuns.ts'
import { useQuizzes, type QuizPreset, type RecentQuiz } from '../store/quizzes.ts'
import { useSettings } from '../store/settings.ts'
import { CheckIcon } from '../components/icons.tsx'
import { JaWords } from '../components/Ja.tsx'
import { Name } from '../components/Loc.tsx'
import { UnfinishedQuiz } from '../components/ResumeQuiz.tsx'
import { Button, Fold, Menu, PageHeader, Segmented, btn } from '../components/ui.tsx'
import { Loaded } from './common.tsx'
import { KIND_LABEL, SharePanel, configSummary, forNewQuestions, quizLink, quizPath, usePersonalLists, useSourceLabels, withoutLists } from './quizCommon.tsx'

// ---------- the sources of a level ----------

interface SourceItem {
  key: string
  step: PathStep
}

function levelSources(o: LevelOutline, reader: Reader): Record<SourceKind, SourceItem[]> {
  const level = o.level
  const info = levelInfo(level)
  const item = (kind: SourceKind, id: string | number, step: PathStep): SourceItem => ({ key: sourceKey({ kind, level, id: String(id) }), step })
  const readingFormats = READING_FORMATS.filter((f) => o.reading?.passages.some((p) => p.format === f))
  return {
    vocab: vocabLessonOrder(level).map((n) => item('vocab', n, { kind: 'vocab', lesson: n })),
    grammar: o.grammarLessons.map((l) => item('grammar', l.lesson, { kind: 'grammar', lesson: l.lesson })),
    // The optional lessons after the path's (kanji no word uses) are not for readers of Chinese.
    kanji: Array.from({ length: info.kanjiLessons + (reader === 'chinese' ? 0 : info.extraKanjiLessons) }, (_, i) => item('kanji', i + 1, { kind: 'kanji', lesson: i + 1 })),
    topic: topicsAt(level, reader).map((x) => item('topic', x.id, { kind: 'topic', topic: x.id as TopicId })),
    // A form's step is the level's lesson that teaches it, or the level's drill step.
    conj: info.vocab > 0 ? conjFormsAt(level).map((f) => item('conj', f, { kind: 'conjugation', lesson: conjLessonIn(level, f, o.path) })) : [],
    reading: [
      ...readingFormats.map((f) => item('reading', f, { kind: 'reading', format: f })),
      ...(o.reading?.cloze.length ? [item('reading', 'cloze', { kind: 'reading', format: 'cloze' })] : []),
    ],
    listening: LISTENING_FORMATS.filter((f) => o.listening.some((x) => x.format === f)).map((f) => item('listening', f, { kind: 'listening', format: f })),
  }
}

function usePathInput() {
  const cards = useProgress((s) => s.cards)
  const done = useProgress((s) => s.done)
  const skipped = useProgress((s) => s.skipped)
  const checkpoints = useProgress((s) => s.checkpoints)
  return (o: LevelOutline): PathInput => ({
    level: o.level,
    vocab: o.vocab,
    grammar: o.grammar,
    kanji: o.kanji,
    reading: o.reading,
    listening: o.listening,
    cards,
    done,
    checkpointPassed: !!checkpoints[o.level]?.passed,
    skipped,
  })
}

/** What the builder edits: `minutes` follows the suggested time until the learner sets it. */
interface Draft extends QuizConfig {
  autoTime?: boolean
  /** The lessons are the ones the page proposed, and the learner has not touched them: the first choice replaces them. */
  proposed?: boolean
}

/** Lessons a new quiz starts with. */
const FIRST_LESSONS = 5

/**
 * A quiz that can be started at once: twenty questions on the last lessons the learner finished at this level, else on
 * its first word lessons. The kinds of question switched off in Settings stay off.
 */
function firstDraft(o: LevelOutline, reader: Reader, input: PathInput, off: ReadonlySet<string>): Draft {
  const lessons = o.path ? readerPath(o.path, reader).stages.flatMap((s) => s.steps.filter((x) => x.kind === 'vocab' || x.kind === 'grammar')) : []
  const finished = lessons.filter((s) => stepProgress(s, input).complete).slice(-FIRST_LESSONS)
  const sources = finished.length
    ? finished.map((s) => sourceKey({ kind: s.kind, level: o.level, id: String(s.lesson) }))
    : Array.from({ length: Math.min(FIRST_LESSONS, levelInfo(o.level).vocabLessons) }, (_, i) => sourceKey({ kind: 'vocab', level: o.level, id: String(i + 1) }))
  return { sources, types: QTYPES.filter((x) => !off.has(practiceKindOf(x))), count: 20, order: 'mixed', mode: 'practice', proposed: true }
}

/** Types the selected sources can give. */
function relevantTypes(sources: readonly string[]): QType[] {
  const set = new Set<QType>()
  for (const key of sources) {
    const s = parseSource(key)
    for (const t of sourceTypes(s ? s.kind : 'item', s?.level)) set.add(t)
  }
  return QTYPES.filter((t) => set.has(t))
}

/** A whole number typed by hand: kept in range, and the box may be empty while typing. */
function NumberInput({ value, max, label, testid, onChange }: { value: number; max: number; label: string; testid: string; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value))
  const shown = text === '' || Number(text) === value ? text : String(value)
  return (
    <input
      type="number"
      min={1}
      max={max}
      inputMode="numeric"
      value={shown}
      aria-label={label}
      data-testid={testid}
      onChange={(e) => {
        const n = Math.round(Number(e.target.value))
        if (e.target.value === '' || !Number.isFinite(n)) return setText('')
        const ok = Math.max(1, Math.min(max, n))
        setText(String(ok))
        onChange(ok)
      }}
      onBlur={() => setText(String(value))}
      className="min-h-11 w-28 rounded-sm border border-edge bg-sheet px-3 text-base"
    />
  )
}

// ---------- the page ----------

export function QuizBuilderPage() {
  const t = useT()
  const state = useLoad('quiz-outlines', () => Promise.all(availableLevels.map(loadOutline)))
  return (
    <div className="builder">
      <PageHeader title={t('quiz.title')} back="/learn" />
      <Loaded state={state}>{(outlines) => <QuizBuilder outlines={outlines} />}</Loaded>
    </div>
  )
}

/** Words that stand for a lesson. */
const LESSON_WORDS = 3
const LESSON_KANJI = 8

/** What a lesson is about: the name it has, else its first words or its kanji. */
function lessonNames(o: LevelOutline): (key: string) => { ja: string } | { words: string[] } | { name: LevelOutline['grammarLessons'][number]['title'] } | undefined {
  const words = new Map<number, string[]>()
  const kanji = new Map<number, string[]>()
  const push = (m: Map<number, string[]>, lesson: number, text: string, max: number) => {
    const list = m.get(lesson) ?? []
    if (list.length < max) m.set(lesson, [...list, text])
  }
  for (const v of o.vocab) push(words, v.lesson, stripFurigana(v.word), LESSON_WORDS)
  for (const k of o.kanji) push(kanji, k.lesson, k.char, LESSON_KANJI)
  return (key) => {
    const s = parseSource(key)
    const n = Number(s?.id)
    if (s?.kind === 'grammar') {
      const lesson = o.grammarLessons.find((l) => l.lesson === n)
      return lesson && { name: lesson.title }
    }
    if (s?.kind === 'vocab') return { words: words.get(n) ?? [] }
    if (s?.kind === 'kanji') return { ja: (kanji.get(n) ?? []).join(' ') }
    return undefined
  }
}

function QuizBuilder({ outlines }: { outlines: LevelOutline[] }) {
  const t = useT()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const labels = useSourceLabels()
  const pathInput = usePathInput()
  const lists = usePersonalLists()
  const unlocked = useProgress((s) => s.unlocked)
  const voice = useJapaneseVoice()
  const reader = useSettings((s) => s.reader)
  const offTypes = useSettings((s) => s.offTypes)
  const typeScope = useSettings((s) => s.typeScope)

  const defaultLevel =
    parseLevelParam(params.get('level') ?? undefined) ?? [...availableLevels].reverse().find((l) => unlocked.includes(l)) ?? availableLevels[0]
  const fromState = (location.state as { config?: QuizConfig } | null)?.config
  const [first] = useState((): Draft => {
    if (fromState) return withoutLists(fromState)
    const o = outlines.find((x) => x.level === defaultLevel) ?? outlines[0]
    return firstDraft(o, reader, pathInput(o), new Set<string>(effectiveOff(offTypes, typeScope)))
  })
  const [kept, setDraft] = useResumable<Draft>('draft', first)
  // (A draft from when there was an endless mode may still be open.)
  const draft = useMemo(() => ({ ...kept, count: asCount(kept.count) }), [kept])
  // A preset or a recent quiz opened with Edit replaces the draft once.
  const applied = useRef(false)
  useEffect(() => {
    if (fromState && !applied.current) {
      applied.current = true
      setDraft(withoutLists(fromState))
    }
  }, [fromState, setDraft])
  const update = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))

  const [tab, setTab] = useState<Level>(() => first.sources.map(parseSource).find((s) => s)?.level ?? defaultLevel)
  const outline = outlines.find((o) => o.level === tab) ?? outlines[0]
  const sourcesOf = useMemo(() => new Map(outlines.map((o) => [o.level, levelSources(o, reader)])), [outlines, reader])

  const selected = new Set(draft.sources)
  // From the latest draft: several quick clicks before a render must all count. What the learner chooses first takes the
  // place of the lessons proposed; to take one of those out is a choice too, and keeps the others.
  const toggle = (keys: string[], on: boolean) =>
    setDraft((d) => ({
      ...d,
      proposed: undefined,
      sources: on ? [...new Set([...(d.proposed ? [] : d.sources), ...keys])] : d.sources.filter((k) => !keys.includes(k)),
    }))

  // Which sources are finished or skipped on the study path.
  const status = useMemo(() => {
    const finished = new Set<string>()
    const skipped = new Set<string>()
    for (const o of outlines) {
      const input = pathInput(o)
      for (const items of Object.values(sourcesOf.get(o.level)!)) {
        for (const it of items) {
          if (stepProgress(it.step, input).complete) finished.add(it.key)
          else if (stepState(it.step, input).skipped) skipped.add(it.key)
        }
      }
    }
    return { finished, skipped }
  }, [outlines, sourcesOf, pathInput])

  const levelKeys = (l: Level) => Object.values(sourcesOf.get(l) ?? {}).flat().map((x) => x.key)
  const frozen = freezePersonal(draft, lists)
  const relevant = relevantTypes(draft.sources)
  const modeTypes = typesForMode(relevant, draft.mode)
  const chosenTypes = modeTypes.filter((x) => draft.types.includes(x))
  const { autoTime, proposed: _proposed, ...untimed } = frozen as Draft
  const [seed, setSeed] = useState(randomSeed)

  const content = useQuizContent(draft.sources.length ? frozen : undefined)
  // 題型範圍: which the ticked types amount to (a hand-picked mix is neither).
  const scopeOf = (types: readonly QType[]): TypeScope | 'custom' => {
    const shown = relevant.length ? relevant : QTYPES
    const on = shown.filter((x) => types.includes(x))
    if (on.length === shown.length) return 'all'
    if (on.length && on.length === shown.filter(isJlptType).length && on.every(isJlptType)) return 'jlpt'
    return 'custom'
  }
  const scope = scopeOf(draft.types)
  const setScope = (s: TypeScope) => update({ types: s === 'jlpt' ? QTYPES.filter(isJlptType) : [...QTYPES] })

  // The quiz as it would be started now: how many questions there really are (not every word fits every format), how
  // many are asked and which. Only the list; the questions are made while the quiz is taken.
  const planned: QuizConfig = { ...untimed, types: chosenTypes, v: 3, reader, minutes: undefined, perQuestion: undefined }
  const planKey = JSON.stringify(planned)
  const data = content.status === 'ready' ? content.data : undefined
  const deck = useMemo(() => {
    const c = JSON.parse(planKey) as QuizConfig
    return data && c.sources.length && c.types.length ? quizDeck(c, data, seed) : undefined
  }, [planKey, data, seed])
  const available = deck?.available ?? 0
  const size = deck?.total ?? 0
  // Only the exam's types, and not enough of them for the count asked for.
  const short = scope === 'jlpt' && !!data && chosenTypes.length > 0 && typeof draft.count === 'number' && available < draft.count
  const test = draft.mode === 'test'
  const suggested = useMemo(() => suggestedTime(deck && test ? allSlots(deck) : []), [deck, test])
  const minutes = draft.minutes && autoTime ? suggested.minutes : draft.minutes
  const effective: QuizConfig = { ...planned, minutes: test ? minutes : undefined, perQuestion: test ? draft.perQuestion : undefined }

  const [shareLink, setShareLink] = useState<string>()
  const [presetName, setPresetName] = useState('')
  const [saved, setSaved] = useState(false)
  const savePreset = useQuizzes((s) => s.savePreset)
  useEffect(() => {
    setShareLink(undefined)
    setSaved(false)
  }, [draft])

  const ready = available > 0
  const runConfig: QuizConfig = { ...effective, count: draft.count === 'all' ? 'all' : size || draft.count }
  const start = () => {
    navigate(quizPath(runConfig, seed), { state: { start: true, fresh: true } })
    setSeed(randomSeed())
  }

  const custom = typeof draft.count === 'number' && !COUNTS.includes(draft.count)
  const countLimit = available || MAX_COUNT
  const comma = t('quiz.comma')
  const what = sourceSummary(draft.sources, levelKeys, {
    kind: (k) => t(KIND_LABEL[k]),
    name: (key) => (/^\d+$/.test(labels.short(key)) ? undefined : labels.short(key)),
    personal: labels.short,
    some: (k, n) => t(k === 'vocab' || k === 'grammar' || k === 'kanji' ? 'quiz.sum.lessons' : 'quiz.sum.some', { kind: t(KIND_LABEL[k]), n }),
    whole: (level) => t('quiz.quick.level', { level }),
    sources: (n) => t('quiz.summary.sources', { n }),
    sep: t('quiz.sep'),
    comma,
  })
  const howMany = !draft.sources.length
    ? undefined
    : content.status === 'error'
      ? t('common.error')
      : content.status !== 'ready'
        ? t('quiz.counting')
        : ready
          ? t('quiz.summary.questions', { n: num(size) })
          : t('quiz.empty')

  const groups = sourcesOf.get(outline.level)!
  const nameOf = useMemo(() => lessonNames(outline), [outline])
  const personal = PERSONAL.filter((p) => lists[p].length > 0 || selected.has(p))
  const quick = (id: string, keys: string[], label: string) =>
    keys.some((k) => !selected.has(k)) && (
      <button type="button" className="quiet" data-testid={`quick-${id}`} onClick={() => toggle(keys, true)}>
        {label}
      </button>
    )

  /** One lesson, topic or form: its name, and whether the learner has finished it. */
  const row = (key: string, name: ReactNode, number?: string, note?: ReactNode) => (
    <li key={key}>
      <label className="pick" data-testid={`src-${key}`}>
        <input type="checkbox" checked={selected.has(key)} onChange={(e) => toggle([key], e.target.checked)} />
        {number && <span className="pick-n">{number}</span>}
        <span className="pick-name">{name}</span>
        {note}
      </label>
    </li>
  )
  const lessonRow = (it: SourceItem) => {
    const label = labels.short(it.key)
    const numbered = /^\d+$/.test(label)
    const name = numbered ? nameOf(it.key) : undefined
    return row(
      it.key,
      !numbered ? label : name && 'words' in name ? <JaWords words={name.words} /> : name && 'ja' in name ? <span lang="ja">{name.ja}</span> : name ? <Name text={name.name} /> : t('common.lesson', { n: label }),
      numbered ? label : undefined,
      status.finished.has(it.key) ? (
        <span className="pick-note">
          <CheckIcon aria-hidden className="text-act" />
          <span className="sr-only">{t('common.done')}</span>
        </span>
      ) : status.skipped.has(it.key) ? (
        <span className="pick-note">{t('path.skipped')}</span>
      ) : undefined,
    )
  }

  const picker = (
    <section aria-label={t('quiz.sources')}>
      <Segmented<Level>
        label={t('quiz.level')}
        value={tab}
        onChange={setTab}
        options={outlines.map((o) => ({ value: o.level, label: o.level }))}
      />
      <div className="mt-3 border-b border-line" data-testid={`sources-${outline.level}`}>
        {SOURCE_KINDS.map((kind) => {
          const items = groups[kind]
          if (items.length === 0) return null
          const keys = items.map((x) => x.key)
          const on = keys.filter((k) => selected.has(k))
          const names = on.map(labels.short)
          const numbers = names.filter((x) => /^\d+$/.test(x)).map(Number)
          const list = [...names.filter((x) => !/^\d+$/.test(x)), ...(numbers.length ? [ranges(numbers, comma)] : [])].join(comma)
          return (
            <Fold key={kind} title={t(KIND_LABEL[kind])} note={on.length === keys.length ? t('quiz.all') : list} testid={`group-${kind}`}>
              <p className="pick-all">
                <button type="button" className="quiet" onClick={() => toggle(keys, on.length < keys.length)} aria-label={`${t(on.length < keys.length ? 'quiz.selectAll' : 'quiz.none')}: ${t(KIND_LABEL[kind])}`}>
                  {t(on.length < keys.length ? 'quiz.selectAll' : 'quiz.none')}
                </button>
              </p>
              <ul className="picks">{items.map(lessonRow)}</ul>
            </Fold>
          )
        })}
        {personal.length > 0 && (
          <ul data-testid="group-personal">
            {personal.map((p) => row(p, labels.short(p), undefined, <span className="pick-note tabular-nums">{t('quiz.items', { n: num(lists[p].length) })}</span>))}
          </ul>
        )}
      </div>
      <p className="picks-quick">
        {status.finished.size > 0 && quick('finished', [...status.finished], t('quiz.quick.finished'))}
        {quick('level', levelKeys(tab), t('quiz.quick.level', { level: tab }))}
        {status.skipped.size > 0 && quick('skipped', [...status.skipped], t('quiz.quick.skipped'))}
        {draft.sources.length > 0 && (
          <button type="button" className="quiet" data-testid="quick-clear" onClick={() => update({ sources: [], proposed: undefined })}>
            {t('quiz.clear')}
          </button>
        )}
      </p>
    </section>
  )

  const count = (
    <section className="page-part">
      <h2>{t('quiz.count')}</h2>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented<string>
          even
          label={t('quiz.count')}
          value={custom ? 'custom' : String(draft.count)}
          onChange={(v) => update({ count: v === 'all' ? v : v === 'custom' ? (custom ? draft.count : Math.min(15, countLimit)) : Number(v) })}
          options={[...COUNTS.map((n) => ({ value: String(n), label: String(n) })), { value: 'custom', label: t('quiz.count.custom') }, { value: 'all', label: t('quiz.count.all') }]}
        />
        {custom && (
          <NumberInput
            value={draft.count as number}
            max={countLimit}
            label={available ? t('quiz.count.ofAll', { n: num(available) }) : t('quiz.count.customLabel')}
            testid="count-input"
            onChange={(count) => update({ count })}
          />
        )}
      </div>
      {draft.sources.length > 0 && content.status === 'ready' && (
        <p className="mt-2 text-sm text-soft" data-testid="available">
          {t('quiz.available', { n: num(available) })}
        </p>
      )}
      {short && (
        <p className="mt-2 border-l-2 border-edge pl-3 text-sm" data-testid="scope-short">
          {t('quiz.scope.short', { n: available })}
        </p>
      )}
    </section>
  )

  const timer = test && (
    <div className="mt-4">
      <h3 className="field-label">{t('quiz.timer')}</h3>
      <Segmented<string>
        label={t('quiz.timer')}
        value={draft.perQuestion ? 'question' : draft.minutes ? 'total' : 'off'}
        onChange={(v) =>
          update({
            minutes: v === 'total' ? (draft.minutes ?? suggested.minutes) : undefined,
            autoTime: v === 'total' ? (draft.minutes ? autoTime : true) : undefined,
            perQuestion: v === 'question' ? (draft.perQuestion ?? SECONDS_CHOICES.find((s) => s >= suggested.seconds) ?? SECONDS_CHOICES.at(-1)) : undefined,
          })
        }
        options={[
          { value: 'off', label: t('quiz.timer.off') },
          { value: 'question', label: t('quiz.timer.question') },
          { value: 'total', label: t('quiz.timer.total') },
        ]}
      />
      {draft.perQuestion ? (
        <div className="mt-3">
          <Segmented<string>
            label={t('quiz.timer.seconds')}
            value={String(draft.perQuestion)}
            onChange={(v) => update({ perQuestion: Number(v) })}
            options={SECONDS_CHOICES.map((s) => ({ value: String(s), label: t('quiz.seconds', { n: s }) }))}
          />
          <p className="mt-2 text-sm text-soft" data-testid="timer-suggested">
            {t('quiz.timer.suggestedSeconds', { n: suggested.seconds })}
          </p>
        </div>
      ) : minutes ? (
        <div className="mt-3">
          <div className="flex flex-wrap items-center gap-2">
            <NumberInput value={minutes} max={MAX_MINUTES} label={t('quiz.timer.minutes')} testid="minutes-input" onChange={(n) => update({ minutes: n, autoTime: false })} />
            <span>{t('quiz.timer.unit')}</span>
            {minutes !== suggested.minutes && (
              <button type="button" className="quiet" data-testid="timer-use" onClick={() => update({ autoTime: true })}>
                {t('quiz.timer.use')}
              </button>
            )}
          </div>
          {size > 0 && (
            <p className="mt-2 text-sm text-soft" data-testid="timer-suggested">
              {t('quiz.timer.suggested', { n: num(size), m: num(suggested.minutes) })}
            </p>
          )}
        </div>
      ) : null}
    </div>
  )

  const mode = (
    <section className="page-part">
      <h2>{t('quiz.mode')}</h2>
      <Segmented<QuizConfig['mode']>
        label={t('quiz.mode')}
        value={draft.mode}
        onChange={(mode) => update({ mode })}
        options={[
          { value: 'practice', label: t('quiz.mode.practice') },
          { value: 'test', label: t('quiz.mode.test') },
        ]}
      />
      <p className="mt-2 text-sm text-soft">{t(draft.mode === 'practice' ? 'quiz.mode.practiceAbout' : draft.perQuestion ? 'quiz.mode.testAboutTimed' : 'quiz.mode.testAbout')}</p>
      {timer}
    </section>
  )

  const types = (
    <Fold title={t('quiz.types')} note={scope === 'custom' ? t('quiz.types.some', { n: chosenTypes.length }) : t(scope === 'jlpt' ? 'quiz.scope.jlpt' : 'quiz.scope.all')} testid="quiz-types">
      <div data-testid="quiz-scope" className="mb-4">
        <Segmented<TypeScope | 'custom'>
          label={t('quiz.scope')}
          value={scope}
          onChange={(s) => s !== 'custom' && setScope(s)}
          options={[
            { value: 'jlpt', label: t('quiz.scope.jlpt') },
            { value: 'all', label: t('quiz.scope.all') },
          ]}
        />
      </div>
      {([true, false] as const).map((jlpt) => {
        const group = relevant.filter((x) => isJlptType(x) === jlpt)
        if (!group.length) return null
        const name = t(jlpt ? 'quiz.types.jlpt' : 'quiz.types.other')
        return (
          <div key={String(jlpt)} className="mt-3" data-testid={jlpt ? 'types-jlpt' : 'types-other'}>
            <h3 className="field-label">{name}</h3>
            <ul className="picks" role="group" aria-label={name}>
              {group.map((type) => {
                const checked = draft.types.includes(type)
                return (
                  <li key={type}>
                    <label className="pick">
                      <input
                        type="checkbox"
                        checked={checked}
                        data-testid={`type-${type}`}
                        onChange={(e) => update({ types: e.target.checked ? [...new Set([...draft.types, type])] : draft.types.filter((x) => x !== type) })}
                      />
                      <span className="pick-name">
                        {t(`quiz.type.${type}` as Key)}
                        {TYPED.has(type) && test && checked && <small>{t('quiz.typedTest')}</small>}
                        {NEEDS_VOICE.has(type) && !voice && checked && <small>{t('quiz.noVoice')}</small>}
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
      {draft.sources.some((k) => parseSource(k)?.kind === 'conj') && (
        <label className="pick mt-3 border-t border-line">
          <input type="checkbox" checked={!!draft.allVerbs} data-testid="all-verbs" onChange={(e) => update({ allVerbs: e.target.checked || undefined })} />
          <span className="pick-name">
            {t('quiz.allVerbs')}
            <small>{t('quiz.allVerbs.about')}</small>
          </span>
        </label>
      )}
    </Fold>
  )

  const more = (
    <div className="page-part border-b border-line !pt-0">
      {relevant.length > 0 && types}
      <Fold title={t('quiz.order')} note={t(draft.order === 'mixed' ? 'quiz.order.mixed' : 'quiz.order.grouped')} testid="quiz-order">
        <Segmented<QuizConfig['order']>
          label={t('quiz.order')}
          value={draft.order}
          onChange={(order) => update({ order })}
          options={[
            { value: 'mixed', label: t('quiz.order.mixed') },
            { value: 'grouped', label: t('quiz.order.grouped') },
          ]}
        />
      </Fold>
      {ready && (
        <Fold title={t('quiz.result.shareTitle')} testid="quiz-keep">
          <form
            className="flex max-w-xl gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (!presetName.trim() || draft.sources.length === 0) return
              savePreset(presetName, { ...effective, count: draft.count, types: chosenTypes.length ? chosenTypes : draft.types })
              setPresetName('')
              setSaved(true)
            }}
          >
            <input
              value={presetName}
              onChange={(e) => {
                setPresetName(e.target.value)
                setSaved(false)
              }}
              maxLength={60}
              placeholder={t('quiz.presetName')}
              aria-label={t('quiz.presetName')}
              data-testid="preset-name"
              className="field min-w-0 flex-1"
            />
            <Button type="submit" variant="secondary" disabled={!presetName.trim()} data-testid="preset-save">
              {t(saved ? 'quiz.saved' : 'quiz.savePreset')}
            </Button>
          </form>
          <div className="mt-3 max-w-xl">
            {shareLink ? (
              <SharePanel link={shareLink} />
            ) : (
              <Button variant="secondary" onClick={() => deck && setShareLink(quizLink(runConfig, seed, deck.fingerprint()))} data-testid="quiz-share">
                {t('quiz.share')}
              </Button>
            )}
          </div>
        </Fold>
      )}
    </div>
  )

  return (
    <>
      <Unfinished />
      {picker}
      {count}
      {mode}
      {more}
      <SavedQuizzes onEdit={(config) => { setDraft(withoutLists(config)); window.scrollTo({ top: 0, behavior: 'instant' }) }} />
      {/* Always in sight: what will be asked, and the button that starts it. */}
      <div className="start-bar" data-testid="start-bar">
        <p aria-live="polite" data-testid="quiz-summary">
          {what ? (
            <>
              <span>{what}</span>
              {howMany && (
                <span className="start-count">
                  <span className="start-sep">{t('quiz.sep')}</span>
                  {howMany}
                </span>
              )}
              {content.status === 'error' && (
                <button type="button" className="quiet" onClick={content.retry} data-testid="quiz-retry">
                  {t('common.retry')}
                </button>
              )}
            </>
          ) : (
            t('quiz.pickSources')
          )}
        </p>
        <Button onClick={start} disabled={!ready} data-testid="quiz-start">
          {t('quiz.begin')}
        </Button>
      </div>
    </>
  )
}

/** The usual sizes; any other is typed. */
const COUNTS: number[] = [10, 20, 50, 100, 200, 500]

/** Quizzes that were left half done: the same list Home shows the latest of. */
function Unfinished() {
  const t = useT()
  const runs = useQuizRuns((s) => s.runs)
  if (!runs.length) return null
  return (
    <section className="mb-6 border-y border-line" data-testid="unfinished">
      <h2 className="sr-only">{t('quiz.resume.list')}</h2>
      <ul className="divide-y divide-line">
        {runs.map((r) => (
          <li key={r.id} className="py-3">
            <UnfinishedQuiz run={r} />
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Quizzes the learner named, then the last ones taken: start again, or change and start. */
function SavedQuizzes({ onEdit }: { onEdit: (config: QuizConfig) => void }) {
  const t = useT()
  const lang = useLang()
  const navigate = useNavigate()
  const lists = usePersonalLists()
  const reader = useSettings((s) => s.reader)
  const presets = useQuizzes((s) => s.presets)
  const recent = useQuizzes((s) => s.recent)
  const onDelete = useQuizzes((s) => s.deletePreset)
  const onClearRecent = useQuizzes((s) => s.clearRecent)
  const when = (at: number) => new Date(at).toLocaleDateString(lang === 'en' ? 'en' : 'zh-TW', { month: 'short', day: 'numeric' })
  const presetRow = (p: QuizPreset) => (
    <li key={p.id} className="saved-row">
      <span>
        <b>{p.name}</b>
        <small>{configSummary(t, p.config)}</small>
      </span>
      <Button
        variant="secondary"
        onClick={() => navigate(quizPath(forNewQuestions(freezePersonal(p.config, lists), reader), randomSeed()), { state: { start: true, fresh: true } })}
        data-testid="preset-start"
      >
        {t('quiz.go')}
      </Button>
      <Menu label={`${t('path.menu')}: ${p.name}`}>
        <button type="button" onClick={() => onEdit(p.config)}>
          {t('quiz.edit')}
        </button>
        <button type="button" onClick={() => window.confirm(t('quiz.deleteConfirm', { name: p.name })) && onDelete(p.id)}>
          {t('quiz.delete')}
        </button>
      </Menu>
    </li>
  )
  const recentRow = (r: RecentQuiz) => (
    <li key={r.id} className="saved-row">
      <span>
        <b className="tabular-nums">
          {when(r.at)}
          {r.score && ` ‧ ${t('quiz.result.score', { correct: r.score.correct, total: r.score.total })}`}
        </b>
        <small>{configSummary(t, r.config)}</small>
      </span>
      <Link to={quizPath(r.config, r.seed)} state={{ start: true }} className={btn('secondary')}>
        {t('quiz.retake')}
      </Link>
      <Menu label={`${t('path.menu')}: ${when(r.at)}`}>
        <button type="button" onClick={() => onEdit(r.config)}>
          {t('quiz.edit')}
        </button>
      </Menu>
    </li>
  )
  return (
    <>
      {presets.length > 0 && (
        <section className="page-part">
          <h2>{t('quiz.presets')}</h2>
          <ul data-testid="presets">{presets.map(presetRow)}</ul>
        </section>
      )}
      {recent.length > 0 && (
        <section className="page-part">
          <h2>{t('quiz.recent')}</h2>
          <ul data-testid="recent">{recent.map(recentRow)}</ul>
          <button type="button" className="quiet mt-1" onClick={onClearRecent}>
            {t('quiz.recent.clear')}
          </button>
        </section>
      )}
    </>
  )
}
