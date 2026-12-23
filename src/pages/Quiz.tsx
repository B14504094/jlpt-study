import type { Reader } from '../lib/readerPath.ts'
import { useSettings } from '../store/settings.ts'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { availableLevels, levelInfo, loadOutline, parseLevelParam, topicIndex, topicsAt, useLoad, vocabLessonName, vocabLessonOrder, type LevelOutline } from '../data/index.ts'
import { useQuizContent } from '../data/quizContent.ts'
import { LISTENING_FORMATS, READING_FORMATS, type Level, type PathStep, type TopicId } from '../data/schema.ts'
import { num, useLang, useT, type Key } from '../i18n/index.ts'
import {
  COUNT_CHOICES,
  MAX_COUNT,
  MAX_MINUTES,
  NEEDS_VOICE,
  PERSONAL,
  QTYPES,
  SECONDS_CHOICES,
  SOURCE_KINDS,
  TYPED,
  asCount,
  canonicalSources,
  compareScores,
  conjFormsAt,
  conjLessonIn,
  decodeQuiz,
  encodeQuiz,
  freezePersonal,
  isPersonal,
  parseSource,
  percent,
  quizFingerprint,
  scoreQuiz,
  sourceKey,
  sourceTypes,
  typesForMode,
  type QType,
  type QuizConfig,
  type QuizContent,
  type SourceKind,
  type Tally,
} from '../lib/customQuiz.ts'
import { isJlptType, type TypeScope } from '../lib/jlptFormat.ts'
import { CHUNK, allSlots, pickDeck, quizDeck, resumeDeck, suggestedTime, type QuizDeck, type Slot } from '../lib/quizDeck.ts'
import { gradeAnswer, isTestable, type TestAnswer, type TestQuestion } from '../lib/testAnswers.ts'
import { PASS_SHARE, stepProgress, stepState, type PathInput } from '../lib/path.ts'
import { randomSeed } from '../lib/rng.ts'
import { useResumable } from '../lib/resume.ts'
import { useJapaneseVoice } from '../lib/speech.ts'
import { dayNumber, dueIds } from '../lib/srs.ts'
import { ja, type Question } from '../lib/types.ts'
import { useProgress } from '../store/progress.ts'
import { newRunId, readAnswers, runPath, useQuizRuns, type QuizRun as SavedRun, type SavedAnswer } from '../store/quizRuns.ts'
import { useQuizzes, type QuizPreset, type RecentQuiz } from '../store/quizzes.ts'
import { CheckIcon, CrossIcon } from '../components/icons.tsx'
import { Pager } from '../components/Pager.tsx'
import { UnfinishedQuiz } from '../components/ResumeQuiz.tsx'
import { Session } from '../components/Session.tsx'
import { KanjiRow } from '../components/study.tsx'
import { Test } from '../components/Test.tsx'
import { Button, Card, Chip, PageHeader, ProgressBar, Segmented, btn } from '../components/ui.tsx'
import { AnswerReview } from './Checkpoint.tsx'
import { Loaded, SectionTitle } from './common.tsx'

// ---------- labels ----------

const KIND_LABEL: Record<SourceKind, Key> = {
  vocab: 'level.vocab',
  grammar: 'level.grammar',
  kanji: 'level.kanji',
  topic: 'quiz.src.topics',
  conj: 'quiz.src.conj',
  reading: 'level.reading',
  listening: 'level.listening',
}

/** Labels for sources: a short one for the chip, a full one for lists and results. */
function useSourceLabels() {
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
    topic: topicsAt(level).map((x) => item('topic', x.id, { kind: 'topic', topic: x.id as TopicId })),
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

/** The learner's mistakes and due cards right now. */
function usePersonalLists(): Record<(typeof PERSONAL)[number], string[]> {
  const mistakes = useProgress((s) => s.mistakes)
  const cards = useProgress((s) => s.cards)
  return useMemo(() => ({ mistakes: Object.keys(mistakes), due: dueIds(cards, dayNumber()) }), [mistakes, cards])
}

/** A link that opens this quiz in the app (the same page on any device). */
function quizLink(config: QuizConfig, seed: number, fingerprint?: string, vs?: Tally): string {
  return `${window.location.href.split('#')[0]}#${quizPath(config, seed, fingerprint, vs)}`
}

function quizPath(config: QuizConfig, seed: number, fingerprint?: string, vs?: Tally): string {
  return `/quiz/take/${seed >>> 0}?${encodeQuiz({ config, seed, fingerprint, vs })}`
}

/** A config to edit: `mistakes` and `due` mean the learner's own lists again, and the questions are for this learner. */
function withoutLists({ lists: _lists, reader: _reader, ...config }: QuizConfig): QuizConfig {
  return config
}

/** A config for new questions: made the new way, for this learner. (The same questions again keep the config as it is.) */
const forNewQuestions = (config: QuizConfig, reader: Reader): QuizConfig => ({ ...config, v: 3, reader })

/** What the builder edits: `minutes` follows the suggested time until the learner sets it. */
interface Draft extends QuizConfig {
  autoTime?: boolean
}

const DEFAULT_CONFIG: Draft = { sources: [], types: [...QTYPES], count: 20, order: 'mixed', mode: 'practice' }

/** Types the selected sources can give. */
function relevantTypes(sources: readonly string[]): QType[] {
  const set = new Set<QType>()
  for (const key of sources) {
    const s = parseSource(key)
    for (const t of sourceTypes(s ? s.kind : 'item')) set.add(t)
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
      className="min-h-11 w-28 rounded-xl border border-slate-300 bg-white px-3 text-base dark:border-slate-600 dark:bg-slate-900"
    />
  )
}

// ---------- builder ----------

export function QuizBuilderPage() {
  const t = useT()
  const state = useLoad('quiz-outlines', () => Promise.all(availableLevels.map(loadOutline)))
  return (
    <div>
      <PageHeader title={t('quiz.title')} back="/learn" />
      <p className="-mt-2 mb-4 text-sm text-slate-600 dark:text-slate-300">{t('quiz.intro')}</p>
      <Loaded state={state}>{(outlines) => <QuizBuilder outlines={outlines} />}</Loaded>
    </div>
  )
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
  const presets = useQuizzes((s) => s.presets)
  const recent = useQuizzes((s) => s.recent)

  const fromState = (location.state as { config?: QuizConfig } | null)?.config
  const [kept, setDraft] = useResumable<Draft>('draft', fromState ? withoutLists(fromState) : DEFAULT_CONFIG)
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

  const defaultLevel =
    parseLevelParam(params.get('level') ?? undefined) ?? [...availableLevels].reverse().find((l) => unlocked.includes(l)) ?? availableLevels[0]
  const [tab, setTab] = useState<Level>(defaultLevel)
  const outline = outlines.find((o) => o.level === tab) ?? outlines[0]
  const reader = useSettings((s) => s.reader)
  const sourcesOf = useMemo(() => new Map(outlines.map((o) => [o.level, levelSources(o, reader)])), [outlines, reader])

  const selected = new Set(draft.sources)
  // From the latest draft: several quick clicks before a render must all count.
  const toggle = (keys: string[], on: boolean) =>
    setDraft((d) => ({ ...d, sources: on ? [...new Set([...d.sources, ...keys])] : d.sources.filter((k) => !keys.includes(k)) }))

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
  const { autoTime, ...untimed } = frozen as Draft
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
  const savePreset = useQuizzes((s) => s.savePreset)
  const deletePreset = useQuizzes((s) => s.deletePreset)
  const clearRecent = useQuizzes((s) => s.clearRecent)
  useEffect(() => setShareLink(undefined), [draft])

  const ready = available > 0
  const runConfig: QuizConfig = { ...effective, count: draft.count === 'all' ? 'all' : size || draft.count }
  const start = () => {
    navigate(quizPath(runConfig, seed), { state: { start: true } })
    setSeed(randomSeed())
  }
  const share = () => {
    if (deck) setShareLink(quizLink(runConfig, seed, deck.fingerprint()))
  }

  const custom = typeof draft.count === 'number' && !(COUNT_CHOICES as readonly number[]).includes(draft.count)
  const countLimit = available || MAX_COUNT
  const quick = (
    <Card>
      <h2 className="font-semibold">{t('quiz.quick')}</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="secondary" data-testid="quick-finished" disabled={status.finished.size === 0} onClick={() => toggle([...status.finished], true)}>
          {t('quiz.quick.finished')} · {status.finished.size}
        </Button>
        <Button variant="secondary" data-testid="quick-level" onClick={() => toggle(levelKeys(tab), true)}>
          {t('quiz.quick.level', { level: tab })}
        </Button>
        <Button variant="secondary" data-testid="quick-mistakes" disabled={lists.mistakes.length === 0} onClick={() => toggle(['mistakes'], true)}>
          {t('quiz.mistakes')} · {lists.mistakes.length}
        </Button>
        <Button variant="secondary" data-testid="quick-skipped" disabled={status.skipped.size === 0} onClick={() => toggle([...status.skipped], true)}>
          {t('quiz.quick.skipped')} · {status.skipped.size}
        </Button>
        <Button variant="secondary" data-testid="quick-due" disabled={lists.due.length === 0} onClick={() => toggle(['due'], true)}>
          {t('quiz.due')} · {lists.due.length}
        </Button>
        <Button variant="ghost" data-testid="quick-clear" disabled={draft.sources.length === 0} onClick={() => update({ sources: [] })}>
          {t('quiz.clear')}
        </Button>
      </div>
    </Card>
  )

  const groups = sourcesOf.get(outline.level)!
  const picker = (
    <section aria-label={t('quiz.sources')}>
      <SectionTitle>{t('quiz.sources')}</SectionTitle>
      <div className="-mx-4 mb-3 overflow-x-auto px-4">
        <Segmented<Level>
          label={t('quiz.level')}
          value={tab}
          onChange={setTab}
          options={outlines.map((o) => {
            const n = levelKeys(o.level).filter((k) => selected.has(k)).length
            return { value: o.level, label: n ? `${o.level} (${n})` : o.level }
          })}
        />
      </div>
      <div className="grid gap-3" data-testid={`sources-${outline.level}`}>
        {SOURCE_KINDS.map((kind) => {
          const items = groups[kind]
          if (items.length === 0) return null
          const keys = items.map((x) => x.key)
          const on = keys.filter((k) => selected.has(k)).length
          return (
            <fieldset key={kind} className="rounded-2xl surface p-3.5" data-testid={`group-${kind}`}>
              <legend className="sr-only">{t(KIND_LABEL[kind])}</legend>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <h3 className="font-semibold" aria-hidden="true">
                  {t(KIND_LABEL[kind])}
                </h3>
                <span className="text-sm tabular-nums text-slate-600 dark:text-slate-400">
                  {on}/{keys.length}
                </span>
                <span className="ml-auto flex gap-1">
                  <Button variant="ghost" className="!min-h-9 !px-2 text-sm" onClick={() => toggle(keys, true)} aria-label={`${t('quiz.all')}: ${t(KIND_LABEL[kind])}`}>
                    {t('quiz.all')}
                  </Button>
                  <Button variant="ghost" className="!min-h-9 !px-2 text-sm" onClick={() => toggle(keys, false)} aria-label={`${t('quiz.none')}: ${t(KIND_LABEL[kind])}`}>
                    {t('quiz.none')}
                  </Button>
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {items.map((it) => {
                  const isOn = selected.has(it.key)
                  const fin = status.finished.has(it.key)
                  const skip = status.skipped.has(it.key)
                  return (
                    <button
                      key={it.key}
                      type="button"
                      aria-pressed={isOn}
                      data-testid={`src-${it.key}`}
                      title={labels.full(it.key)}
                      aria-label={`${labels.full(it.key)}${fin ? `, ${t('common.done')}` : skip ? `, ${t('path.skipped')}` : ''}`}
                      onClick={() => toggle([it.key], !isOn)}
                      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl border px-2.5 text-sm font-medium tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
                        isOn
                          ? 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-600'
                          : 'border-slate-300 bg-white text-slate-800 hover:border-indigo-400 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {fin && <CheckIcon className={`h-3.5 w-3.5 ${isOn ? '' : 'text-emerald-700 dark:text-emerald-400'}`} />}
                      {skip && <span aria-hidden="true">↷</span>}
                      <span>{labels.short(it.key)}</span>
                    </button>
                  )
                })}
              </div>
            </fieldset>
          )
        })}
        <fieldset className="rounded-2xl surface p-3.5" data-testid="group-personal">
          <legend className="sr-only">{t('quiz.personal')}</legend>
          <h3 className="mb-2 font-semibold" aria-hidden="true">
            {t('quiz.personal')}
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {PERSONAL.map((p) => {
              const isOn = selected.has(p)
              return (
                <button
                  key={p}
                  type="button"
                  aria-pressed={isOn}
                  data-testid={`src-${p}`}
                  disabled={lists[p].length === 0 && !isOn}
                  onClick={() => toggle([p], !isOn)}
                  className={`inline-flex min-h-11 items-center gap-1 rounded-xl border px-3 text-sm font-medium disabled:opacity-50 ${
                    isOn
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-300 bg-white text-slate-800 hover:border-indigo-400 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100'
                  }`}
                >
                  {labels.short(p)} · {lists[p].length}
                </button>
              )
            })}
          </div>
        </fieldset>
      </div>
    </section>
  )

  const options = (
    <Card>
      <h2 className="font-semibold">{t('quiz.options')}</h2>

      <h3 className="mb-1.5 mt-4 text-sm font-semibold text-slate-700 dark:text-slate-300" id="quiz-count">
        {t('quiz.count')}
      </h3>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented<string>
          label={t('quiz.count')}
          value={custom ? 'custom' : String(draft.count)}
          onChange={(v) => update({ count: v === 'all' ? v : v === 'custom' ? (custom ? draft.count : Math.min(15, countLimit)) : Number(v) })}
          options={[
            ...COUNT_CHOICES.map((n) => ({ value: String(n), label: String(n) })),
            { value: 'custom', label: t('quiz.count.custom') },
            { value: 'all', label: t('quiz.count.all') },
          ]}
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
      <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400" data-testid="available">
        {draft.sources.length === 0
          ? t('quiz.pickSources')
          : content.status === 'ready'
            ? t('quiz.available', { n: num(available) })
            : content.status === 'error'
              ? t('common.error')
              : t('quiz.counting')}
      </p>
      {draft.count === 'all' && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t('quiz.count.allAbout')}</p>}

      {short && (
        <p className="mt-1.5 rounded-lg bg-amber-50 p-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200" data-testid="scope-short">
          {t('quiz.scope.short', { n: available })}
        </p>
      )}

      <h3 className="mb-1.5 mt-4 text-sm font-semibold text-slate-700 dark:text-slate-300">{t('quiz.scope')}</h3>
      <div data-testid="quiz-scope">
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

      <h3 className="mb-1.5 mt-4 text-sm font-semibold text-slate-700 dark:text-slate-300">{t('quiz.types')}</h3>
      {relevant.length === 0 ? (
        <p className="text-sm text-slate-600 dark:text-slate-400">{t('quiz.pickSources')}</p>
      ) : (
        ([true, false] as const).map((jlpt) => {
          const group = relevant.filter((x) => isJlptType(x) === jlpt)
          if (!group.length) return null
          const name = t(jlpt ? 'quiz.types.jlpt' : 'quiz.types.other')
          return (
            <div key={String(jlpt)} className="mt-2" data-testid={jlpt ? 'types-jlpt' : 'types-other'}>
              <h4 className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">{name}</h4>
              <div className="grid gap-1 sm:grid-cols-2" role="group" aria-label={name}>
                {group.map((type) => {
                  const checked = draft.types.includes(type)
                  return (
                    <label key={type} className="flex min-h-11 items-center gap-3 rounded-lg px-1">
                      <input
                        type="checkbox"
                        className="h-5 w-5 shrink-0 accent-indigo-600"
                        checked={checked}
                        data-testid={`type-${type}`}
                        onChange={(e) => update({ types: e.target.checked ? [...new Set([...draft.types, type])] : draft.types.filter((x) => x !== type) })}
                      />
                      <span>
                        {t(`quiz.type.${type}` as Key)}
                        {TYPED.has(type) && draft.mode === 'test' && checked && (
                          <span className="block text-xs text-slate-600 dark:text-slate-400">{t('quiz.typedTest')}</span>
                        )}
                        {NEEDS_VOICE.has(type) && !voice && checked && (
                          <span className="block text-xs text-slate-600 dark:text-slate-400">{t('quiz.noVoice')}</span>
                        )}
                      </span>
                    </label>
                  )
                })}
              </div>
            </div>
          )
        })
      )}

      {draft.sources.some((k) => parseSource(k)?.kind === 'conj') && (
        <>
          <h3 className="mb-1.5 mt-4 text-sm font-semibold text-slate-700 dark:text-slate-300">{t('quiz.conj')}</h3>
          <label className="flex min-h-11 items-center gap-3 rounded-lg px-1">
            <input
              type="checkbox"
              className="h-5 w-5 shrink-0 accent-indigo-600"
              checked={!!draft.allVerbs}
              data-testid="all-verbs"
              onChange={(e) => update({ allVerbs: e.target.checked || undefined })}
            />
            <span>
              {t('quiz.allVerbs')}
              <span className="block text-xs text-slate-600 dark:text-slate-400">{t('quiz.allVerbs.about')}</span>
            </span>
          </label>
        </>
      )}

      <h3 className="mb-1.5 mt-4 text-sm font-semibold text-slate-700 dark:text-slate-300">{t('quiz.order')}</h3>
      <Segmented<QuizConfig['order']>
        label={t('quiz.order')}
        value={draft.order}
        onChange={(order) => update({ order })}
        options={[
          { value: 'mixed', label: t('quiz.order.mixed') },
          { value: 'grouped', label: t('quiz.order.grouped') },
        ]}
      />

      <h3 className="mb-1.5 mt-4 text-sm font-semibold text-slate-700 dark:text-slate-300">{t('quiz.mode')}</h3>
      <Segmented<QuizConfig['mode']>
        label={t('quiz.mode')}
        value={draft.mode}
        onChange={(mode) => update({ mode })}
        options={[
          { value: 'practice', label: t('quiz.mode.practice') },
          { value: 'test', label: t('quiz.mode.test') },
        ]}
      />
      <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">{t(draft.mode === 'practice' ? 'quiz.mode.practiceAbout' : draft.perQuestion ? 'quiz.mode.testAboutTimed' : 'quiz.mode.testAbout')}</p>
      {draft.mode === 'test' && (
        <>
          <h3 className="mb-1.5 mt-4 text-sm font-semibold text-slate-700 dark:text-slate-300">{t('quiz.timer')}</h3>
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
            <div className="mt-2">
              <Segmented<string>
                label={t('quiz.timer.seconds')}
                value={String(draft.perQuestion)}
                onChange={(v) => update({ perQuestion: Number(v) })}
                options={SECONDS_CHOICES.map((s) => ({ value: String(s), label: t('quiz.seconds', { n: s }) }))}
              />
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400" data-testid="timer-suggested">
                {t('quiz.timer.suggestedSeconds', { n: suggested.seconds })}
              </p>
            </div>
          ) : minutes ? (
            <div className="mt-2">
              <div className="flex flex-wrap items-center gap-2">
                <NumberInput value={minutes} max={MAX_MINUTES} label={t('quiz.timer.minutes')} testid="minutes-input" onChange={(n) => update({ minutes: n, autoTime: false })} />
                <span className="text-sm">{t('quiz.timer.unit')}</span>
                {minutes !== suggested.minutes && (
                  <Button variant="ghost" className="!min-h-11 text-sm" data-testid="timer-use" onClick={() => update({ autoTime: true })}>
                    {t('quiz.timer.use')}
                  </Button>
                )}
              </div>
              {size > 0 && (
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400" data-testid="timer-suggested">
                  {t('quiz.timer.suggested', { n: num(size), m: num(suggested.minutes) })}
                </p>
              )}
            </div>
          ) : null}
        </>
      )}

      <div className="mt-5 grid gap-2">
        <Button onClick={start} disabled={!ready} data-testid="quiz-start">
          {ready ? t('quiz.start', { n: num(size) }) : t('quiz.startDisabled')}
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={share} disabled={!ready} data-testid="quiz-share">
            {t('quiz.share')}
          </Button>
          <form
            className="contents"
            onSubmit={(e) => {
              e.preventDefault()
              if (!presetName.trim() || draft.sources.length === 0) return
              savePreset(presetName, { ...effective, count: draft.count, types: chosenTypes.length ? chosenTypes : draft.types })
              setPresetName('')
            }}
          >
            <input
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              maxLength={60}
              placeholder={t('quiz.presetName')}
              aria-label={t('quiz.presetName')}
              data-testid="preset-name"
              className="min-h-11 min-w-0 rounded-xl border border-slate-300 bg-white px-3 text-base dark:border-slate-600 dark:bg-slate-900"
            />
            <Button type="submit" variant="secondary" className="col-span-2" disabled={!presetName.trim() || draft.sources.length === 0} data-testid="preset-save">
              {t('quiz.savePreset')}
            </Button>
          </form>
        </div>
        {shareLink && <SharePanel link={shareLink} />}
      </div>
    </Card>
  )

  return (
    <div>
      <UnfinishedQuizzes />
      {(presets.length > 0 || recent.length > 0) && (
        <SavedQuizzes presets={presets} recent={recent} onEdit={(config) => setDraft(withoutLists(config))} onDelete={deletePreset} onClearRecent={clearRecent} />
      )}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="grid gap-4">
          {quick}
          <SelectedList sources={canonicalSources(draft.sources)} label={labels.full} onRemove={(k) => toggle([k], false)} />
          {picker}
        </div>
        <div className="lg:sticky lg:top-6">{options}</div>
      </div>
    </div>
  )
}

function SelectedList({ sources, label, onRemove }: { sources: string[]; label: (key: string) => string; onRemove: (key: string) => void }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  if (sources.length === 0) return null
  const shown = open ? sources : sources.slice(0, 8)
  return (
    <Card>
      <h2 className="font-semibold" data-testid="selected-count">
        {t('quiz.selected', { n: sources.length })}
      </h2>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {shown.map((k) => (
          <li key={k}>
            <button
              type="button"
              onClick={() => onRemove(k)}
              aria-label={t('quiz.remove', { name: label(k) })}
              className="inline-flex min-h-9 items-center gap-1 rounded-full bg-indigo-50 px-3 text-sm text-indigo-800 hover:bg-indigo-100 dark:bg-indigo-950 dark:text-indigo-200 dark:hover:bg-indigo-900"
            >
              {label(k)} <CrossIcon className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>
      {sources.length > 8 && (
        <Button variant="ghost" className="mt-1 !min-h-9 text-sm" onClick={() => setOpen(!open)}>
          {open ? t('quiz.showLess') : t('quiz.showAll', { n: sources.length })}
        </Button>
      )}
    </Card>
  )
}

function countSummary(t: ReturnType<typeof useT>, count: QuizConfig['count']): string {
  return count === 'all' ? t('quiz.count.all') : t('quiz.summary.questions', { n: num(count) })
}

function timeSummary(t: ReturnType<typeof useT>, config: QuizConfig): string[] {
  if (config.mode !== 'test') return []
  return config.perQuestion ? [t('quiz.perQuestion', { n: config.perQuestion })] : config.minutes ? [t('quiz.minutes', { n: config.minutes })] : []
}

function configSummary(t: ReturnType<typeof useT>, config: QuizConfig): string {
  return [t('quiz.summary.sources', { n: config.sources.length }), countSummary(t, config.count), t(`quiz.mode.${config.mode}`), ...timeSummary(t, config)].join(t('quiz.sep'))
}

/** Quizzes that were left half done: the same list Home shows the latest of. */
function UnfinishedQuizzes() {
  const t = useT()
  const runs = useQuizRuns((s) => s.runs)
  if (!runs.length) return null
  return (
    <Card className="mb-4" data-testid="unfinished">
      <h2 className="font-semibold">{t('quiz.resume.list')}</h2>
      <ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-800">
        {runs.map((r) => (
          <li key={r.id} className="py-2">
            <UnfinishedQuiz run={r} />
          </li>
        ))}
      </ul>
    </Card>
  )
}

function SavedQuizzes({
  presets,
  recent,
  onEdit,
  onDelete,
  onClearRecent,
}: {
  presets: QuizPreset[]
  recent: RecentQuiz[]
  onEdit: (config: QuizConfig) => void
  onDelete: (id: string) => void
  onClearRecent: () => void
}) {
  const t = useT()
  const lang = useLang()
  const navigate = useNavigate()
  const lists = usePersonalLists()
  const reader = useSettings((s) => s.reader)
  const when = (at: number) => new Date(at).toLocaleDateString(lang === 'en' ? 'en' : 'zh-TW', { month: 'short', day: 'numeric' })
  return (
    <div className="mb-4 grid gap-4 lg:grid-cols-2">
      {presets.length > 0 && (
        <Card>
          <h2 className="font-semibold">{t('quiz.presets')}</h2>
          <ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-800" data-testid="presets">
            {presets.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 py-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{p.name}</div>
                  <div className="text-sm text-slate-600 dark:text-slate-400">{configSummary(t, p.config)}</div>
                </div>
                <Button
                  className="!min-h-10"
                  onClick={() => navigate(quizPath(forNewQuestions(freezePersonal(p.config, lists), reader), randomSeed()), { state: { start: true } })}
                  data-testid="preset-start"
                >
                  {t('quiz.go')}
                </Button>
                <Button variant="secondary" className="!min-h-10" onClick={() => onEdit(p.config)}>
                  {t('quiz.edit')}
                </Button>
                <Button
                  variant="ghost"
                  className="!min-h-10"
                  aria-label={t('quiz.deletePreset', { name: p.name })}
                  onClick={() => {
                    if (window.confirm(t('quiz.deleteConfirm', { name: p.name }))) onDelete(p.id)
                  }}
                >
                  <CrossIcon />
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {recent.length > 0 && (
        <Card>
          <div className="flex items-center gap-2">
            <h2 className="font-semibold">{t('quiz.recent')}</h2>
            <Button variant="ghost" className="ml-auto !min-h-9 text-sm" onClick={onClearRecent}>
              {t('quiz.clear')}
            </Button>
          </div>
          <ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-800" data-testid="recent">
            {recent.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 py-2">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">
                    {when(r.at)}
                    {r.score && (
                      <span className="ml-2 font-normal tabular-nums text-slate-600 dark:text-slate-400">
                        {t('quiz.result.score', { correct: r.score.correct, total: r.score.total })}
                      </span>
                    )}
                  </div>
                  <div className="text-sm text-slate-600 dark:text-slate-400">{configSummary(t, r.config)}</div>
                </div>
                <Link to={quizPath(r.config, r.seed)} state={{ start: true }} className={btn('secondary', '!min-h-10')}>
                  {t('quiz.retake')}
                </Link>
                <Button variant="ghost" className="!min-h-10" onClick={() => onEdit(r.config)}>
                  {t('quiz.edit')}
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

function SharePanel({ link, score }: { link: string; score?: Tally }) {
  const t = useT()
  const [copied, setCopied] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800/70" data-testid="share-panel">
      <p className="text-sm">{score ? t('quiz.share.withScore', { correct: score.correct, total: score.total }) : t('quiz.share.about')}</p>
      <div className="mt-2 flex gap-2">
        <input
          ref={input}
          readOnly
          value={link}
          aria-label={t('quiz.share.link')}
          data-testid="share-link"
          onFocus={(e) => e.currentTarget.select()}
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-600 dark:bg-slate-900"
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

// ---------- taking a quiz ----------

export function QuizRunPage() {
  const t = useT()
  const [params] = useSearchParams()
  const seedParam = useParams().seed
  const shared = useMemo(() => decodeQuiz(params), [params])
  const state = useQuizContent(shared?.config)
  return (
    <div>
      <PageHeader title={t('quiz.title')} back="/quiz" />
      {!shared || String(shared.seed) !== seedParam ? (
        <Card className="text-center" >
          <p className="py-6 text-slate-600 dark:text-slate-300" data-testid="quiz-bad-link">
            {t('quiz.badLink')}
          </p>
          <Link to="/quiz" className={btn('secondary')}>
            {t('quiz.title')}
          </Link>
        </Card>
      ) : (
        <Loaded state={state}>{(content) => <QuizRun key={`${seedParam}?${params.toString()}`} shared={shared} content={content} />}</Loaded>
      )}
    </div>
  )
}

interface Run {
  deck: QuizDeck
  /** The questions of a retry (those that were wrong). */
  only?: Slot[]
  key: number
  /** Its place among the unfinished quizzes (none for a path review). */
  id?: string
  recentId?: string
  /** A quiz that is picked up again: what was answered, and where a test was. */
  answers?: SavedAnswer[]
  at?: Pick<SavedRun, 'left' | 'current'>
  /** Answers that were dropped, because an update has changed their question. */
  lost?: number
}

/** A study-path review run through the quiz: where it leaves to, how to start new questions, what passing does. */
export interface ReviewRun {
  title: ReactNode
  /** The steps it covers, shown before it starts. */
  about: ReactNode
  exitTo: string
  /** The same review with other questions. */
  newPath: (seed: number) => string
  /** Called with the score of a full run (not a retry of the wrong ones). */
  onScore: (percent: number) => void
}

export function QuizRun({ shared, content, review }: { shared: NonNullable<ReturnType<typeof decodeQuiz>>; content: QuizContent; review?: ReviewRun }) {
  const t = useT()
  const location = useLocation()
  const labels = useSourceLabels()
  const { config, seed } = shared
  const path = runPath(`${location.pathname}${location.search}`)
  const deck = useMemo(() => quizDeck(config, content, seed), [config, content, seed])
  // (A link to the old endless mode with fewer questions than a chunk also counted the start of its second round.)
  const uncertain = /[?&]n=endless(&|$)/.test(location.search) && deck.total < CHUNK
  const differs = useMemo(() => !!shared.fingerprint && !uncertain && shared.fingerprint !== deck.fingerprint(), [shared, uncertain, deck])
  const addRecent = useQuizzes((s) => s.addRecent)
  // This quiz, when it was left half done. Read once: from here on this page is what changes it.
  const [left] = useState(() => (review ? undefined : useQuizRuns.getState().runs.find((r) => r.path === path)))
  const [run, setRun] = useState<Run | null>(null)
  const begin = () => {
    // A path review is not one of the learner's own quizzes: it stays out of Recent quizzes, and is not kept for later.
    setRun({ deck, key: Date.now(), ...(!review && { id: newRunId(), recentId: addRecent(config, seed) }) })
  }
  const resume = (saved: SavedRun) => {
    const { answers, only } = readAnswers(saved.id)
    // A quiz from before some questions were taken out: those answered already stay, the others are not asked.
    const kept = deck.keeping?.(answers as { id: string; type: QType }[]) ?? deck
    const own = only ? pickDeck(kept, only as Slot[], answers as { id: string; type: QType }[]) : kept
    const current = (saved.current && deck.now?.(saved.current)?.id) || saved.current
    const again = { key: Date.now(), id: saved.id, recentId: saved.recentId, ...(only && { only: deck.now ? allSlots(own) : (only as Slot[]) }) }
    if (saved.mode === 'test') {
      // An answer is kept when its question is still the same one.
      const same = answers.filter((x) => {
        const q = own.find(x.id, x.type as QType)
        return !!q && (!x.fp || x.fp === quizFingerprint([q]))
      })
      setRun({ ...again, deck: own, answers: same, at: { left: saved.left, current }, lost: answers.length - same.length })
    } else {
      const r = resumeDeck(own, answers as { id: string; type: QType }[], saved.total !== null && saved.answered >= saved.total)
      setRun({ ...again, deck: r.deck, answers: answers.filter((_, i) => r.kept[i]), lost: r.kept.filter((k) => !k).length })
    }
  }
  // Started from the builder, a preset or a recent quiz, or picked up from Home: no intro. A reload goes on too.
  const from = location.state as { start?: boolean; resume?: boolean } | null
  const started = useRef(false)
  useEffect(() => {
    if (started.current || deck.total === 0 || !(from?.start || from?.resume)) return
    started.current = true
    if (left) resume(left)
    else if (from.start) begin()
  }) // eslint-disable-line react-hooks/exhaustive-deps

  if (deck.total === 0) {
    return (
      <Card className="text-center">
        <p className="py-6 text-slate-600 dark:text-slate-300" data-testid="quiz-empty">
          {t('quiz.empty')}
        </p>
        <Link to={review?.exitTo ?? '/quiz'} className={btn('secondary')}>
          {review ? t('quiz.backToPath') : t('quiz.title')}
        </Link>
      </Card>
    )
  }

  if (!run && review) {
    return (
      <Card>
        <h2 className="text-xl font-bold">{review.title}</h2>
        <div className="mt-1 text-slate-600 dark:text-slate-300" data-testid="quiz-about">
          {review.about}
        </div>
        <Button onClick={begin} className="mt-4 w-full sm:w-auto" data-testid="quiz-begin">
          {t('quiz.begin')}
        </Button>
      </Card>
    )
  }

  if (!run) {
    const shown = canonicalSources(config.sources)
    return (
      <Card>
        <h2 className="text-xl font-bold">{t(shared.fingerprint ? 'quiz.sharedTitle' : 'quiz.readyTitle')}</h2>
        <p className="mt-1 text-slate-600 dark:text-slate-300" data-testid="quiz-about">
          {[...(config.count === 'all' ? [t('quiz.count.all')] : []), countSummary(t, deck.total), t(`quiz.mode.${config.mode}`), ...timeSummary(t, config)].join(t('quiz.sep'))}
        </p>
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {shown.slice(0, 12).map((k) => (
            <li key={k}>
              <Chip>{labels.full(k)}</Chip>
            </li>
          ))}
          {shown.length > 12 && <li className="text-sm text-slate-600 dark:text-slate-400">{t('quiz.andMore', { n: shown.length - 12 })}</li>}
        </ul>
        {shared.vs && (
          <p className="mt-3 rounded-xl bg-indigo-50 p-3 font-semibold text-indigo-900 dark:bg-indigo-950 dark:text-indigo-100" data-testid="quiz-vs">
            {t('quiz.vs.intro', { correct: shared.vs.correct, total: shared.vs.total })}
          </p>
        )}
        {differs && (
          <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100" data-testid="quiz-differs" role="status">
            {t('quiz.differs')}
          </p>
        )}
        {left && (
          <p className="mt-3 text-sm" data-testid="quiz-left">
            {t('quiz.resume.here')} {t('quiz.resume.progress', { a: num(left.answered), b: num(left.total ?? deck.total) })}
          </p>
        )}
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {left && (
            <Button onClick={() => resume(left)} data-testid="quiz-resume">
              {t('quiz.resume.go')}
            </Button>
          )}
          <Button variant={left ? 'secondary' : 'primary'} onClick={begin} data-testid="quiz-begin">
            {t(left ? 'quiz.resume.restart' : 'quiz.begin')}
          </Button>
          <Link to="/quiz" state={{ config }} className={btn('secondary')}>
            {t('quiz.editCopy')}
          </Link>
        </div>
      </Card>
    )
  }

  return (
    <QuizSession
      key={run.key}
      run={run}
      path={path}
      config={config}
      seed={seed}
      vs={shared.vs}
      content={content}
      review={review}
      onRetry={(wrong) => setRun({ deck: pickDeck(run.deck, wrong), only: wrong, key: Date.now(), ...(!review && { id: newRunId() }) })}
      onAgain={begin}
    />
  )
}

/** Without a Japanese voice a "hear the word" question shows the word in kana instead. */
/** Without a Japanese voice, what would be heard is shown instead. */
function withoutVoice(q: Question): Question {
  if (q.kind === 'mc' && q.variant === 'listen' && q.audio && !q.prompt) return { ...q, prompt: ja(q.audio) }
  // Which word is written with this reading? (The options lose the reading they show after the word.)
  if (q.kind === 'mc' && q.variant === 'minimalPair' && q.audio)
    return { ...q, audio: undefined, prompt: ja(q.audio), options: q.options.map((o) => (o.t === 'ja' ? ja(o.furi.replace(/（[^）]*）$/, '')) : o)) }
  // Dictation becomes writing the reading of the word shown; numbers, the digits of the number shown.
  if (q.kind === 'type' && q.audio) return { ...q, audio: undefined }
  return q
}

function QuizSession({
  run,
  path,
  config,
  seed,
  content,
  review,
  onRetry,
  onAgain,
  vs,
}: {
  run: Run
  path: string
  config: QuizConfig
  seed: number
  vs?: Tally
  content: QuizContent
  review?: ReviewRun
  onRetry: (wrong: Slot[]) => void
  onAgain: () => void
}) {
  const t = useT()
  const voice = useJapaneseVoice()
  const addMistakes = useProgress((s) => s.addMistakes)
  const [testResult, setTestResult] = useState<{ answers: TestAnswer[]; results: (boolean | null)[] } | null>(null)
  const maps = useMemo(() => {
    const grammar = new Map<string, import('../data/schema.ts').GrammarPoint>()
    const kanji = new Map<string, import('../data/schema.ts').Kanji>()
    for (const l of content.levels.values()) {
      for (const g of l.grammar) grammar.set(g.id, g)
      for (const k of l.kanji) kanji.set(k.id, k)
    }
    return { grammar, kanji }
  }, [content])
  const { deck } = run
  // Read once: a voice that loads mid-quiz must not change the questions on the screen.
  const [question] = useState(() => {
    const silent = new WeakMap<Question, Question>()
    return (i: number): Question | undefined => {
      const q = deck.at(i)?.q
      if (!q || voice) return q
      let shown = silent.get(q)
      if (!shown) silent.set(q, (shown = withoutVoice(q)))
      return shown
    }
  })
  // A path review has at most 15 questions, made at once.
  const [reviewQuestions] = useState(() => (review ? Array.from({ length: deck.total }, (_, i) => question(i)!) : []))

  /** Where this quiz is. The answers are written only when one has changed. */
  const save = (answers: SavedAnswer[], changed: boolean, at: Pick<SavedRun, 'left' | 'current'> = {}) => {
    if (!run.id) return
    useQuizRuns.getState().save(
      {
        id: run.id,
        path,
        mode: config.mode,
        total: deck.total,
        answered: answers.length,
        ...(run.only && { retry: true }),
        ...(run.recentId && { recentId: run.recentId }),
        ...at,
      },
      changed ? { answers, ...(run.only && { only: run.only }) } : undefined,
    )
  }
  const practiced = useRef<SavedAnswer[]>([...(run.answers ?? [])])
  // What each question of the test was answered with, as it is saved.
  const tested = useRef<(SavedAnswer | undefined)[]>([])
  const [testStart] = useState(() => {
    if (config.mode !== 'test' || !run.answers) return undefined
    const byId = new Map(run.answers.map((x) => [x.id, x]))
    const slots = allSlots(deck)
    tested.current = slots.map((s) => byId.get(s.id))
    const answers = tested.current.map((x) => (x?.a ?? null) as TestAnswer)
    const at = slots.findIndex((s) => s.id === run.at?.current)
    return { answers, index: at >= 0 ? at : Math.max(0, answers.indexOf(null)), ...(run.at?.left !== undefined && { left: run.at.left }) }
  })
  const touched = useRef(!!run.answers)

  const results = (res: (boolean | null)[], answers?: TestAnswer[]) => (
    <QuizResults
      run={run}
      results={res}
      config={config}
      seed={seed}
      vs={vs}
      pathReview={review}
      onRetry={onRetry}
      onAgain={onAgain}
      review={answers && <AnswerReview questions={{ total: res.length, at: (i) => question(i) as TestQuestion }} answers={answers} />}
    />
  )
  const lost = !!run.lost && (
    <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100" data-testid="quiz-lost" role="status">
      {t('quiz.resume.changed', { n: run.lost })}
    </p>
  )

  if (config.mode === 'test') {
    if (testResult) return results(testResult.results, testResult.answers)
    return (
      <>
        {lost}
        <Test<TestAnswer>
          questions={[]}
          deck={{
            total: deck.total,
            // Every kind a quiz asks can be answered in a test (flash cards and games are never in a quiz).
            at: (i) => question(i) as TestQuestion,
            saved: testStart,
            onChange: ({ index, answers, left }) => {
              let changed = false
              answers.forEach((a, i) => {
                if ((tested.current[i]?.a ?? null) === a) return
                changed = true
                const s = deck.slot(i)!
                tested.current[i] = a === null ? undefined : { id: s.id, type: s.type, a, fp: quizFingerprint([deck.at(i)!]) }
              })
              // It was only opened: nothing to keep yet (but with a clock it has started).
              if (!touched.current && !changed && index === 0 && left === undefined) return
              const first = !touched.current
              touched.current = true
              save(tested.current.filter((x) => x !== undefined), changed || first, { left, current: deck.slot(index)?.id })
            },
          }}
          minutes={config.minutes}
          perQuestion={config.perQuestion}
          quitTo="/quiz"
          vocab={content.words}
          onFinish={(answers) => {
            // Typed, built and traced answers are checked here, with the choices.
            const wrong = new Set<string>()
            const res = answers.map((a, i) => {
              if (a === null) return null
              const q = question(i)!
              const ok = isTestable(q) ? gradeAnswer(q, a) : null
              // Wrong answers go to the mistakes list; blanks do not.
              if (ok === false) for (const id of q.itemIds) wrong.add(id)
              return ok
            })
            addMistakes([...wrong])
            setTestResult({ answers, results: res })
            window.scrollTo(0, 0)
          }}
        />
      </>
    )
  }
  return (
    <>
      {lost}
      <Session
        questions={reviewQuestions}
        deck={
          review
            ? undefined
            : {
                total: deck.total,
                at: question,
                results: (run.answers ?? []).map((x) => (typeof x.a === 'boolean' ? x.a : null)),
                onResult: (i, a) => {
                  const s = deck.slot(i)!
                  practiced.current.length = i
                  practiced.current.push({ id: s.id, type: s.type, a })
                  save(practiced.current, true)
                },
              }
        }
        vocab={content.words}
        grammar={maps.grammar}
        mode="practice"
        exitTo={review?.exitTo ?? '/quiz'}
        onRestart={onAgain}
        allowSkip
        summary={(res) => results(res)}
        renderMissed={(id) => {
          const k = maps.kanji.get(id)
          return k ? <KanjiRow kanji={k} /> : null
        }}
      />
    </>
  )
}

function TallyRow({ label, tally, testid }: { label: ReactNode; tally: Tally; testid?: string }) {
  const t = useT()
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2" data-testid={testid}>
      <span className="min-w-0 truncate">{label}</span>
      <span className="text-sm tabular-nums text-slate-600 dark:text-slate-400">
        {tally.correct}/{tally.total}
        {t('quiz.sep')}
        {percent(tally)}%
      </span>
      <ProgressBar value={tally.correct} max={tally.total} className="col-span-2 h-1.5" />
    </li>
  )
}

/** Rows of the score by source shown at a time (a quiz on everything has hundreds of sources). */
const SOURCES_PAGE = 25

function QuizResults({
  run,
  results,
  config,
  seed,
  pathReview,
  onRetry,
  onAgain,
  review,
  vs,
}: {
  run: Run
  results: (boolean | null)[]
  config: QuizConfig
  seed: number
  /** The score of the friend who shared the quiz. */
  vs?: Tally
  pathReview?: ReviewRun
  onRetry: (wrong: Slot[]) => void
  onAgain: () => void
  review?: ReactNode
}) {
  const t = useT()
  const navigate = useNavigate()
  const labels = useSourceLabels()
  const finishRecent = useQuizzes((s) => s.finishRecent)
  const savePreset = useQuizzes((s) => s.savePreset)
  const reader = useSettings((s) => s.reader)
  const { recentId } = run
  // Counted once (the results are final): what was asked is all of it, or as far as the learner got before Stop.
  const [{ score, wrong, sources }] = useState(() => {
    const asked = results.map((_, i) => run.deck.slot(i)!)
    const score = scoreQuiz(asked, results)
    return {
      score,
      wrong: asked.filter((_, i) => results[i] !== true).map(({ id, type, source }): Slot => ({ id, type, source })),
      sources: canonicalSources([...score.bySource.keys()]),
    }
  })
  const [page, setPage] = useState(0)
  // It is finished: nothing to pick up later.
  useEffect(() => {
    if (run.id) useQuizRuns.getState().remove(run.id)
  }, [run.id])
  const [showShare, setShowShare] = useState(false)
  const [presetName, setPresetName] = useState('')
  const [saved, setSaved] = useState(false)
  const recorded = useRef(false)
  useEffect(() => {
    if (recentId && !recorded.current) {
      recorded.current = true
      finishRecent(recentId, score.overall)
    }
  }, [recentId, finishRecent, score.overall])
  const scored = useRef(false)
  useEffect(() => {
    if (pathReview && !run.only && !scored.current) {
      scored.current = true
      pathReview.onScore(percent(score.overall))
    }
  }, [pathReview, run.only, score.overall])
  const passed = percent(score.overall) >= PASS_SHARE * 100

  return (
    <div data-testid="quiz-results">
      <Card className="text-center">
        <h2 className="text-2xl font-bold">{t(run.only ? 'quiz.result.retryTitle' : 'quiz.result.title')}</h2>
        <p className="mt-2 text-4xl font-bold text-indigo-600 dark:text-indigo-400" data-testid="quiz-percent">
          {percent(score.overall)}%
        </p>
        <p className="mt-1 text-slate-600 dark:text-slate-300" data-testid="quiz-score">
          {t('quiz.result.score', { correct: num(score.overall.correct), total: num(score.overall.total) })}
          {score.skipped > 0 && (
            <>
              {t('quiz.sep')}
              {t('quiz.result.skipped', { n: num(score.skipped) })}
            </>
          )}
        </p>
        {wrong.length === 0 && <p className="mt-2 font-semibold text-emerald-700 dark:text-emerald-400">{t('practice.summary.perfect')}</p>}
        {vs && !run.only && (
          <div className="mt-3 rounded-xl bg-indigo-50 p-3 dark:bg-indigo-950" data-testid="quiz-vs-result" data-verdict={compareScores(score.overall, vs)}>
            <p className="tabular-nums">{t('quiz.vs.line', { theirs: percent(vs), mine: percent(score.overall) })}</p>
            <p className="font-semibold">{t(`quiz.vs.${compareScores(score.overall, vs)}`)}</p>
          </div>
        )}
        {pathReview && !run.only && (
          <p
            className={`mt-2 font-semibold ${passed ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}
            data-testid="review-verdict"
            data-passed={passed}
          >
            {t(passed ? 'quiz.review.passed' : 'quiz.review.notYet', { pass: PASS_SHARE * 100 })}
          </p>
        )}
        {wrong.length > 0 && <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{t('quiz.result.toMistakes')}</p>}
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          {wrong.length > 0 && (
            <Button onClick={() => onRetry(wrong)} data-testid="quiz-retry-wrong">
              {t('quiz.result.retryWrong', { n: num(wrong.length) })}
            </Button>
          )}
          <Button variant={wrong.length > 0 ? 'secondary' : 'primary'} onClick={onAgain} data-testid="quiz-again">
            {t('quiz.result.again')}
          </Button>
          <Button
            variant="secondary"
            onClick={() => navigate(pathReview ? pathReview.newPath(randomSeed()) : quizPath(forNewQuestions(config, reader), randomSeed()), { state: { start: true } })}
            data-testid="quiz-new"
          >
            {t('quiz.result.newQuestions')}
          </Button>
          <Link to={pathReview?.exitTo ?? '/quiz'} className={btn('secondary')} data-testid="quiz-leave">
            {pathReview ? t('quiz.backToPath') : t('quiz.result.builder')}
          </Link>
        </div>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <h3 className="font-semibold">{t('quiz.result.bySource')}</h3>
          <ul className="divide-y divide-slate-200 dark:divide-slate-800" data-testid="by-source">
            {sources.slice(page * SOURCES_PAGE, (page + 1) * SOURCES_PAGE).map((k) => (
              <TallyRow key={k} label={labels.full(k)} tally={score.bySource.get(k)!} testid={`by-source-${k}`} />
            ))}
          </ul>
          <Pager page={page} size={SOURCES_PAGE} total={sources.length} onPage={setPage} testid="sources-pager" />
        </Card>
        <Card>
          <h3 className="font-semibold">{t('quiz.result.byType')}</h3>
          <ul className="divide-y divide-slate-200 dark:divide-slate-800" data-testid="by-type">
            {QTYPES.filter((x) => score.byType.has(x)).map((x) => (
              <TallyRow key={x} label={t(`quiz.type.${x}` as Key)} tally={score.byType.get(x)!} testid={`by-type-${x}`} />
            ))}
          </ul>
        </Card>
      </div>

      {!run.only && !pathReview && (
        <Card className="mt-4">
          <h3 className="font-semibold">{t('quiz.result.shareTitle')}</h3>
          {showShare ? (
            <div className="mt-2">
              <SharePanel link={quizLink(config, seed, run.deck.fingerprint(), score.overall)} score={score.overall} />
            </div>
          ) : (
            <Button variant="secondary" className="mt-2" onClick={() => setShowShare(true)} data-testid="result-share">
              {t('quiz.share')}
            </Button>
          )}
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (!presetName.trim()) return
              savePreset(presetName, config)
              setSaved(true)
              setPresetName('')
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
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-base dark:border-slate-600 dark:bg-slate-900"
            />
            <Button type="submit" variant="secondary" disabled={!presetName.trim()}>
              {saved ? t('quiz.saved') : t('quiz.savePreset')}
            </Button>
          </form>
        </Card>
      )}
      {review}
    </div>
  )
}
