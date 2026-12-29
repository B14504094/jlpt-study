import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { availableLevels, loadConjVocabOf, parseLevelParam, useLoad } from '../data/index.ts'
import { LEVELS, type GrammarPoint, type Level, type VocabItem } from '../data/schema.ts'
import { useLang, useT, type Key } from '../i18n/index.ts'
import { lessonsAt } from '../lib/conjLessons.ts'
import { FORM_JA, VERB_FORMS, VERB_FORM_LEVEL, type ConjForm } from '../lib/conjugate.ts'
import {
  DRILL_ADJ_FORMS,
  DRILL_KINDS,
  GROUP_KEY,
  N5_VERB_FORMS,
  freshConjSession,
  checkpointVerbForms,
  drillPool,
  type ConjTarget,
  type DrillConfig,
} from '../lib/conjDrill.ts'
import { PASS_SHARE, doneKey } from '../lib/path.ts'
import { memoryOf } from '../lib/asked.ts'
import { mulberry32, randomSeed } from '../lib/rng.ts'
import type { Question } from '../lib/types.ts'
import { DRILL_SIZES, cleanDrill, useDrill, type DrillSettings } from '../store/drill.ts'
import { useAsked } from '../store/asked.ts'
import { newStart } from '../store/opened.ts'
import { useProgress } from '../store/progress.ts'
import { FormName } from '../components/conj.tsx'
import { LangText } from '../components/Loc.tsx'
import { Session } from '../components/Session.tsx'
import { Button, PageHeader, Part, ProgressBar, Segmented, btn } from '../components/ui.tsx'
import { Loaded } from './common.tsx'
import { StepNav } from './StepNav.tsx'

/**
 * The words the drill may use: the verbs and adjectives of the chosen levels, and only those (not every level's
 * whole data, which took over 5 s on a phone).
 */
function useDrillWords(levels: readonly Level[]) {
  const key = LEVELS.filter((l) => levels.includes(l)).join()
  return useLoad(`conj-words-${key}`, () => loadConjVocabOf(levels))
}

const NO_GRAMMAR: ReadonlyMap<string, GrammarPoint> = new Map()

function toConfig(s: DrillSettings): DrillConfig {
  return { verbForms: s.verbForms, adjForms: s.adjForms, kinds: s.kinds, size: s.size, allVerbs: s.allVerbs }
}

function canStart(s: DrillSettings): boolean {
  const forms = s.verbForms.length + s.adjForms.length > 0 && s.kinds.some((k) => k !== 'group')
  return s.levels.some((l) => availableLevels.includes(l)) && (forms || s.kinds.includes('group'))
}

function Pick({ on, onClick, children, testid }: { on: boolean; onClick: () => void; children: ReactNode; testid?: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      data-testid={testid}
      onClick={onClick}
      className="chip"
    >
      {children}
    </button>
  )
}

function Group({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div role="group" aria-label={title} className="mt-6 first:mt-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <span className="field-label">{title}</span>
        {action}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  )
}

function toggled<T>(all: readonly T[], chosen: readonly T[], value: T): T[] {
  return all.filter((x) => (x === value ? !chosen.includes(x) : chosen.includes(x)))
}

export function ConjDrillPage() {
  const t = useT()
  return (
    <div>
      <PageHeader title={t('conj.drill')} back="/conjugation" />
      <Setup />
    </div>
  )
}

function Setup() {
  const t = useT()
  const lang = useLang()
  const drill = useDrill()
  const set = drill.set
  const settings = cleanDrill(drill)
  // A link from the study path (?level=N4) ticks that level, so that passing the drill finishes that level's step,
  // and picks the verb forms that level's path has taught by its drill step (the N5 forms; every form from N4 on).
  const [params] = useSearchParams()
  const linked = parseLevelParam(params.get('level') ?? undefined)
  useEffect(() => {
    if (linked && availableLevels.includes(linked)) set({ levels: [linked], verbForms: [...checkpointVerbForms(linked)] })
  }, [linked]) // eslint-disable-line react-hooks/exhaustive-deps
  // The setup shows at once; the word count follows when the chosen levels' words are in (the last count stays
  // while another level loads).
  const words = useDrillWords(settings.levels)
  const [shown, setShown] = useState<readonly VocabItem[]>()
  useEffect(() => {
    if (words.status === 'ready') setShown(words.data)
  }, [words])
  const pool = useMemo(() => (shown ? drillPool(shown) : undefined), [shown])
  const ready = canStart(settings)
  const quick = (label: Key, forms: readonly (typeof VERB_FORMS)[number][], testid: string) => (
    <button
      type="button"
      data-testid={testid}
      onClick={() => set({ verbForms: [...forms] })}
      className="quiet"
    >
      {t(label)}
    </button>
  )

  return (
    <div data-testid="drill-setup">
      <p className="measure -mt-2 mb-6 text-soft">{t('conj.drill.intro')}</p>
      <div>
        <Group title={t('conj.drill.levels')}>
          {LEVELS.map((level) => {
            const available = availableLevels.includes(level)
            return available ? (
              <Pick key={level} on={settings.levels.includes(level)} onClick={() => set({ levels: toggled(LEVELS, settings.levels, level) })}>
                {level}
              </Pick>
            ) : (
              <span
                key={level}
                className="chip border-dashed"
                title={t('common.comingSoon')}
              >
                {level}
              </span>
            )
          })}
        </Group>
        <p className="mt-1.5 min-h-4 text-xs text-soft" data-testid="drill-words" aria-live="polite">
          {pool ? t('conj.drill.words', { verbs: pool.verbs.length, adjs: pool.adjs.length }) : t('common.loading')}
        </p>

        <Group
          title={t('conj.drill.verbForms')}
          action={
            <span className="flex flex-wrap gap-x-3">
              {quick('conj.drill.select.n5', N5_VERB_FORMS, 'forms-n5')}
              {quick('conj.drill.select.all', VERB_FORMS, 'forms-all')}
              {quick('conj.drill.select.none', [], 'forms-none')}
            </span>
          }
        >
          {(['N5', 'N4'] as const).map((level) => (
            <div key={level} role="group" aria-label={level} className="mb-2 w-full">
              <p aria-hidden="true" className="mb-1 text-sm text-soft">
                {level}
              </p>
              <div className="flex flex-wrap gap-2">
                {VERB_FORMS.filter((form) => VERB_FORM_LEVEL[form] === level).map((form) => (
                  <Pick
                    key={form}
                    testid={`pick-${form}`}
                    on={settings.verbForms.includes(form)}
                    onClick={() => set({ verbForms: toggled(VERB_FORMS, settings.verbForms, form) })}
                  >
                    <span lang="ja" className="font-ja">
                      {FORM_JA[form]}
                    </span>
                    <LangText lang={lang} className="text-xs text-soft">
                      {t(`conj.form.${form}` as Key)}
                    </LangText>
                  </Pick>
                ))}
              </div>
            </div>
          ))}
        </Group>

        <Group title={t('conj.drill.adjForms')}>
          {DRILL_ADJ_FORMS.map((form) => (
            <Pick
              key={form}
              testid={`pick-adj-${form}`}
              on={settings.adjForms.includes(form)}
              onClick={() => set({ adjForms: toggled(DRILL_ADJ_FORMS, settings.adjForms, form) })}
            >
              <span lang="ja" className="font-ja">
                {FORM_JA[form]}
              </span>
              <LangText lang={lang} className="text-xs text-soft">
                {t(`conj.form.${form}` as Key)}
              </LangText>
            </Pick>
          ))}
        </Group>

        <Group title={t('conj.drill.kinds')}>
          {DRILL_KINDS.map((kind) => (
            <Pick
              key={kind}
              testid={`kind-${kind}`}
              on={settings.kinds.includes(kind)}
              onClick={() => set({ kinds: toggled(DRILL_KINDS, settings.kinds, kind) })}
            >
              {t(`conj.drill.kind.${kind}` as Key)}
            </Pick>
          ))}
        </Group>

        <label className="mt-4 flex min-h-11 items-center gap-3">
          <input type="checkbox" className="h-5 w-5 shrink-0 accent-act" checked={settings.allVerbs} data-testid="all-verbs" onChange={(e) => set({ allVerbs: e.target.checked })} />
          <span>
            {t('quiz.allVerbs')}
            <span className="block text-sm text-soft">{t('quiz.allVerbs.about')}</span>
          </span>
        </label>

        <div className="mt-6">
          <p className="field-label">{t('conj.drill.size')}</p>
          <Segmented<string>
            label={t('conj.drill.size')}
            value={String(settings.size)}
            onChange={(v) => set({ size: Number(v) })}
            options={DRILL_SIZES.map((n) => ({ value: String(n), label: String(n) }))}
          />
        </div>

        {ready ? (
          <Link to="/conjugation/drill/run" className={btn('primary', 'mt-6 w-full sm:w-52')} data-testid="drill-start">
            {t('conj.drill.start')}
          </Link>
        ) : (
          <>
            <Button className="mt-6 w-full sm:w-52" disabled data-testid="drill-start">
              {t('conj.drill.start')}
            </Button>
            <p className="mt-2 text-sm text-ink">{t('conj.drill.empty')}</p>
          </>
        )}
      </div>

      <Part title={t('conj.accuracy.title')}>
        <Accuracy />
      </Part>

      <Link to="/conjugation" className={btn('ghost', 'mt-4 -ml-5')}>
        {t('conj.home.reference')}
      </Link>
      {linked && <StepNav level={linked} step="conjugation" />}
    </div>
  )
}

/** Right answers out of all answers for each form, from every drill, review and checkpoint so far. */
function Accuracy() {
  const t = useT()
  const tally = useProgress((s) => s.conj)
  const targets: ConjTarget[] = [...VERB_FORMS, ...DRILL_ADJ_FORMS.filter((f) => f !== 'te'), GROUP_KEY]
  const rows = targets
    .map((key) => ({ key, right: tally[key]?.right ?? 0, total: (tally[key]?.right ?? 0) + (tally[key]?.wrong ?? 0) }))
    .filter((r) => r.total > 0)
  if (rows.length === 0) {
    return (
      <p className="text-soft" data-testid="accuracy-none">
        {t('conj.accuracy.none')}
      </p>
    )
  }
  return (
    <div className="grid gap-3">
      {rows.map((r) => {
        const pct = Math.round((r.right / r.total) * 100)
        return (
          <div key={r.key} data-testid={`accuracy-${r.key}`}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
              {r.key === GROUP_KEY ? <span className="font-semibold">{t('conj.drill.kind.group')}</span> : <FormName form={r.key as ConjForm} />}
              <span className="shrink-0 tabular-nums text-soft">
                {t('conj.accuracy.row', { right: r.right, total: r.total })}
                {t('quiz.sep')}
                {pct}%
              </span>
            </div>
            <ProgressBar value={r.right} max={r.total} />
          </div>
        )
      })}
    </div>
  )
}

export function ConjDrillRunPage() {
  const t = useT()
  const [levels] = useState(() => cleanDrill(useDrill.getState()).levels)
  const state = useDrillWords(levels)
  return (
    <div>
      <PageHeader title={t('conj.drill')} />
      <Loaded state={state}>{(words) => <Run words={words} />}</Loaded>
    </div>
  )
}

function Run({ words }: { words: readonly VocabItem[] }) {
  const vocab = useMemo(() => new Map(words.map((v) => [v.id, v])), [words])
  const build = (): { seed: number; questions: Question[] } => {
    const seed = randomSeed()
    const settings = cleanDrill(useDrill.getState())
    const questions = canStart(settings) ? newStart(freshConjSession(words, toConfig(settings), mulberry32(seed), memoryOf(useAsked.getState().map))) : []
    return { seed, questions }
  }
  const [run, setRun] = useState(build)
  const markDone = useProgress((s) => s.markDone)
  // The path step of N3 to N1 is this drill with their level ticked; N5 and N4 have lessons instead.
  const [step] = useState(() => {
    const { levels } = cleanDrill(useDrill.getState())
    return levels.length === 1 && !lessonsAt(levels[0]).length ? levels[0] : undefined
  })
  return (
    <Session
      key={run.seed}
      questions={run.questions}
      vocab={vocab}
      grammar={NO_GRAMMAR}
      mode="practice"
      level={step}
      exitTo="/conjugation/drill"
      onRestart={() => setRun(build())}
      onComplete={(correct, total) => {
        // A drill of 80 % or more finishes the conjugation step of each level it covered.
        const score = Math.round((correct / total) * 100)
        if (correct >= total * PASS_SHARE) for (const l of cleanDrill(useDrill.getState()).levels) markDone(doneKey.conj(l), score)
      }}
    />
  )
}
