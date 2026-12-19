import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { availableLevels, loadDocs, parseLevelParam, useLoad, vocabLessonName, type LoadedDocs } from '../data/index.ts'
import type { Level } from '../data/schema.ts'
import { useLang, useT, type Key } from '../i18n/index.ts'
import {
  COLUMNS,
  DEFAULT_PRINT_COLUMNS,
  OPTIONAL_COLUMNS,
  POS_FILTERS,
  GROUP_FILTERS,
  type GroupFilter,
  SORTS,
  STATUSES,
  columnLabelKey,
  filterRows,
  isListKind,
  isRowLearned,
  listColumns,
  listRows,
  maxLesson,
  pairRows,
  screenColumns,
  sortRows,
  toggleColumn,
  type ColumnId,
  type ListFilter,
  type ListKind,
  type ListRow,
  type PosFilter,
  type Sort,
  type Status,
} from '../lib/wordList.ts'
import { useProgress } from '../store/progress.ts'
import { Button, Card, PageHeader, Segmented } from '../components/ui.tsx'
import { Loaded, NotFound } from './common.tsx'
import './wordList.css'

/** Rows drawn on the screen at first; the print button draws them all. */
const PAGE = 200

export function WordListPage() {
  const kind = useParams().kind
  if (!isListKind(kind)) return <NotFound />
  return <WordListLoader kind={kind} />
}

function WordListLoader({ kind }: { kind: ListKind }) {
  const t = useT()
  // The search index of the level, or of every level for 『all levels』: one small file each, no lessons.
  const [params] = useSearchParams()
  const asked = parseLevelParam(params.get('level') ?? undefined)
  const level = asked && availableLevels.includes(asked) ? asked : undefined
  const state = useLoad(`list-${level ?? 'all'}`, () => loadDocs(level ? [level] : availableLevels))
  // While another level loads, the list stays (with its filters) instead of a spinner.
  const [shown, setShown] = useState<LoadedDocs>()
  useEffect(() => {
    if (state.status === 'ready') setShown(state.data)
  }, [state])
  // A level that does not load (offline, not saved) is named above the list, whose filters stay; only a page that
  // never showed a list is an error page.
  const loaded = state.status === 'ready' ? state.data : state.status === 'error' && shown && level ? { docs: [], missing: [level] } : shown
  return (
    <div data-testid="word-list-page" aria-busy={state.status === 'loading' || undefined}>
      <div className="print:hidden">
        <PageHeader title={t(`list.title.${kind}` as Key)} back="/learn" />
      </div>
      {loaded ? <WordListBody key={kind} kind={kind} docs={loaded.docs} missing={loaded.missing} /> : <Loaded state={state}>{() => null}</Loaded>}
    </div>
  )
}

const selectClass =
  'h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base dark:border-slate-600 dark:bg-slate-900'

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-1 text-sm font-medium text-slate-700 dark:text-slate-200">
      {label}
      {children}
    </label>
  )
}

function Check({ label, checked, onChange, testid, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; testid: string; disabled?: boolean }) {
  return (
    <label className="flex min-h-11 items-center gap-2.5 text-base">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        data-testid={testid}
        className="h-5 w-5 shrink-0 accent-indigo-600"
      />
      {label}
    </label>
  )
}

function WordListBody({ kind, docs, missing }: { kind: ListKind } & LoadedDocs) {
  const t = useT()
  const lang = useLang()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const cards = useProgress((s) => s.cards)
  const mistakes = useProgress((s) => s.mistakes)

  const asked = parseLevelParam(params.get('level') ?? undefined)
  const level: Level | 'all' = asked && availableLevels.includes(asked) ? asked : 'all'

  const [filter, setFilter] = useState<Omit<ListFilter, 'level'>>({ pos: 'all', group: 'all', status: 'all', query: '' })
  const [sort, setSort] = useState<Sort>('lesson')
  const [hide, setHide] = useState({ reading: false, meaning: false })
  const [printOpen, setPrintOpen] = useState(false)
  const [printColumns, setPrintColumns] = useState<ColumnId[]>([...DEFAULT_PRINT_COLUMNS[kind]])
  const [compact, setCompact] = useState(false)
  // While the sheet is being printed every row is drawn (and the compact sheet has its own layout).
  const [printing, setPrinting] = useState(false)
  const [limit, setLimit] = useState(PAGE)

  const all = useMemo(() => listRows(kind, docs), [kind, docs])
  const lessons = maxLesson(all, level)
  const full: ListFilter = { ...filter, level }
  const shown = useMemo(
    () => sortRows(filterRows(all, full, { cards, mistakes }), sort),
    [all, level, filter, cards, mistakes, sort], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const visible = printing ? shown : shown.slice(0, limit)

  const change = (patch: Partial<Omit<ListFilter, 'level'>>) => {
    setFilter((f) => ({ ...f, ...patch }))
    setLimit(PAGE)
    setPrinting(false)
  }
  const setLevel = (v: string) => {
    setParams(v === 'all' ? {} : { level: v }, { replace: true })
    change({ from: undefined, to: undefined })
  }

  // The print stylesheet (wordList.css) applies only while this page is open.
  useEffect(() => {
    document.documentElement.classList.add('list-printing')
    const done = () => setPrinting(false)
    window.addEventListener('afterprint', done)
    return () => {
      document.documentElement.classList.remove('list-printing')
      window.removeEventListener('afterprint', done)
    }
  }, [])

  const print = () => {
    // Draw the whole list first, then open the browser's print dialog (which saves a PDF too).
    flushSync(() => setPrinting(true))
    window.print()
  }

  const date = useMemo(() => new Date().toLocaleDateString(lang === 'en' ? 'en-GB' : 'zh-TW', { year: 'numeric', month: 'long', day: 'numeric' }), [lang])
  const screen = new Set(screenColumns(kind, level === 'all'))
  const onPrint = new Set<ColumnId>(['head', ...printColumns])
  const cols = listColumns(kind, COLUMNS[kind], hide)
  // On the screen and on the sheet a column can be shown or not, independently of the other.
  const vis = (id: ColumnId) => {
    const s = screen.has(id)
    const p = onPrint.has(id)
    return s && p ? '' : s ? 'print:hidden' : p ? 'hidden print:table-cell' : 'hidden'
  }
  const firstOnSheet = cols.find((c) => onPrint.has(c.id))?.id
  const anyBlank = cols.some((c) => c.blank && onPrint.has(c.id))

  const levelOptions: (Level | 'all')[] = ['all', ...availableLevels]
  const lessonOptions = Array.from({ length: lessons }, (_, i) => i + 1)
  const lessonLabel = (r: ListRow) => (r.kind === 'vocab' && vocabLessonName(r.level, r.lesson) ? (lang === 'en' ? vocabLessonName(r.level, r.lesson)!.en : vocabLessonName(r.level, r.lesson)!.zhHant) : String(r.lesson))

  const cell = (r: ListRow, id: ColumnId, blank: boolean): ReactNode => {
    if (blank) return null
    switch (id) {
      case 'done':
        return isRowLearned(r, cards) ? (
          <>
            <span aria-hidden="true">✓</span>
            <span className="sr-only">{t('list.col.done')}</span>
          </>
        ) : null
      case 'head':
        return (
          <span lang="ja" className={r.kind === 'kanji' ? 'text-2xl' : 'font-medium'}>
            {r.head}
          </span>
        )
      case 'reading':
        return <span lang="ja">{r.reading}</span>
      case 'on':
        return <span lang="ja">{r.on}</span>
      case 'kun':
        return <span lang="ja">{r.kun}</span>
      case 'formation':
        return <span lang="ja">{r.formation}</span>
      case 'meaning':
        return <span lang={lang}>{lang === 'en' ? r.meaning.en : r.meaning.zhHant}</span>
      case 'pos':
        return r.pos.map((p) => t(`pos.${p}` as Key)).join(lang === 'en' ? ', ' : '、')
      case 'class':
        return r.verbGroup ? t(`conj.group.${r.verbGroup}` as Key) : r.adjType ? t(`conj.group.${r.adjType}` as Key) : null
      case 'strokes':
        return r.strokes
      case 'lesson':
        return lessonLabel(r)
      case 'level':
        return r.level
    }
  }

  const head = (group: string) =>
    cols.map((c) => (
      <th key={group + c.id} scope="col" data-col={c.id} className={`${vis(c.id)} ${group && c.id === firstOnSheet ? 'list-gap' : ''} px-3 py-2 text-left align-bottom font-semibold`}>
        {c.id === 'done' ? (
          <>
            <span aria-hidden="true">✓</span>
            <span className="sr-only">{t('list.col.done')}</span>
          </>
        ) : (
          t(columnLabelKey(kind, c.id) as Key)
        )}
      </th>
    ))
  const body = (r: ListRow | undefined, group: string) =>
    cols.map((c) => (
      <td
        key={group + c.id}
        data-col={c.id}
        data-blank={c.blank ? 'true' : undefined}
        className={`${vis(c.id)} ${group && c.id === firstOnSheet ? 'list-gap' : ''} px-3 py-2 align-top ${c.id === 'meaning' ? 'min-w-40' : ''} ${c.id === 'done' ? 'text-emerald-700 dark:text-emerald-400' : ''}`}
      >
        {r && cell(r, c.id, c.blank)}
      </td>
    ))

  const compactSheet = printing && compact
  // The sheet says 『all levels』 only when they all are on it.
  const level_ =
    level !== 'all' ? t('list.sheet.level', { level }) : missing.length ? t('list.sheet.level', { level: availableLevels.filter((l) => !missing.includes(l)).join(t('offline.sep')) }) : t('list.sheet.allLevels')

  return (
    <div>
      <div className="print:hidden">
        <p className="-mt-2 mb-3 text-sm text-slate-600 dark:text-slate-300">{t('list.about')}</p>
        <div className="mb-3 overflow-x-auto">
          <Segmented<ListKind>
            label={t('list.kind')}
            value={kind}
            onChange={(k) => navigate(`/list/${k}${level === 'all' ? '' : `?level=${level}`}`, { replace: true })}
            options={(['vocab', 'kanji', 'grammar'] as const).map((k) => ({ value: k, label: t(`list.kind.${k}` as Key) }))}
          />
        </div>

        <Card>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Field label={t('list.level')}>
              <select value={level} onChange={(e) => setLevel(e.target.value)} data-testid="list-level" className={selectClass}>
                {levelOptions.map((l) => (
                  <option key={l} value={l}>
                    {l === 'all' ? t('list.levelAll') : l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('list.status')}>
              <select value={filter.status} onChange={(e) => change({ status: e.target.value as Status })} data-testid="list-status" className={selectClass}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t(`list.status.${s}` as Key)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('list.lessonFrom')}>
              <select
                value={filter.from ?? ''}
                onChange={(e) => change({ from: e.target.value ? Number(e.target.value) : undefined })}
                data-testid="list-from"
                className={selectClass}
              >
                <option value="">{t('list.lessonAny')}</option>
                {lessonOptions.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('list.lessonTo')}>
              <select
                value={filter.to ?? ''}
                onChange={(e) => change({ to: e.target.value ? Number(e.target.value) : undefined })}
                data-testid="list-to"
                className={selectClass}
              >
                <option value="">{t('list.lessonAny')}</option>
                {lessonOptions.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </Field>
            {kind === 'vocab' && (
              <Field label={t('list.pos')}>
                <select value={filter.pos} onChange={(e) => change({ pos: e.target.value as PosFilter })} data-testid="list-pos" className={selectClass}>
                  {POS_FILTERS.map((p) => (
                    <option key={p} value={p}>
                      {t(`list.pos.${p}` as Key)}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {kind !== 'grammar' && (
              <Field label={t('list.group')}>
                <select value={filter.group} onChange={(e) => change({ group: e.target.value as GroupFilter })} data-testid="list-group" className={selectClass}>
                  {GROUP_FILTERS.map((g) => (
                    <option key={g} value={g}>
                      {t(`list.group.${g}` as Key)}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label={t('list.sort')}>
              <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} data-testid="list-sort" className={selectClass}>
                {SORTS.map((s) => (
                  <option key={s} value={s}>
                    {t(`list.sort.${s}` as Key)}
                  </option>
                ))}
              </select>
            </Field>
            <div className="col-span-2">
              <Field label={t('list.search')}>
                <input
                  type="search"
                  value={filter.query}
                  onChange={(e) => change({ query: e.target.value })}
                  placeholder={t('list.search.placeholder')}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  data-testid="list-search"
                  className={selectClass}
                />
              </Field>
            </div>
          </div>

          <fieldset className="mt-3 flex flex-wrap items-center gap-x-6">
            <legend className="sr-only">{t('list.selfTest')}</legend>
            <span className="text-sm font-medium text-slate-700 dark:text-slate-200" aria-hidden="true">
              {t('list.selfTest')}
            </span>
            {kind !== 'grammar' && (
              <Check label={t('list.hideReading')} checked={hide.reading} onChange={(v) => setHide((h) => ({ ...h, reading: v }))} testid="list-hide-reading" />
            )}
            <Check label={t('list.hideMeaning')} checked={hide.meaning} onChange={(v) => setHide((h) => ({ ...h, meaning: v }))} testid="list-hide-meaning" />
          </fieldset>
        </Card>

        {missing.length > 0 && (
          <p role="status" className="mt-3 text-sm text-slate-600 dark:text-slate-300" data-testid="list-missing">
            {t('list.missing', { levels: missing.join(t('offline.sep')) })}
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button onClick={() => setPrintOpen((o) => !o)} aria-expanded={printOpen} data-testid="list-print">
            {t('list.print')}
          </Button>
          <p className="text-sm text-slate-600 dark:text-slate-300" data-testid="list-count" role="status">
            {t('list.count', { n: visible.length, m: shown.length })}
          </p>
        </div>

        {printOpen && (
          <Card className="mt-3">
            <div data-testid="list-print-options" role="group" aria-label={t('list.print.title')}>
              <h2 className="font-semibold">{t('list.print.title')}</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t('list.print.about')}</p>
              <h3 className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">{t('list.print.columns')}</h3>
              <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
                {OPTIONAL_COLUMNS(kind).map((c) => (
                  <Check
                    key={c}
                    label={t(columnLabelKey(kind, c) as Key)}
                    checked={printColumns.includes(c)}
                    onChange={() => setPrintColumns((cur) => toggleColumn(kind, cur, c))}
                    testid={`print-col-${c}`}
                  />
                ))}
              </div>
              <div className="mt-1 border-t border-slate-200 pt-1 dark:border-slate-700">
                <Check label={t('list.print.compact')} checked={compact} onChange={setCompact} testid="print-compact" />
                <Check label={t('list.print.hideMeanings')} checked={hide.meaning} onChange={(v) => setHide((h) => ({ ...h, meaning: v }))} testid="print-hide-meanings" />
                {kind !== 'grammar' && (
                  <Check
                    label={t('list.print.differs')}
                    checked={filter.group === 'differs'}
                    onChange={(v) => change({ group: v ? 'differs' : 'all' })}
                    testid="print-differs"
                  />
                )}
              </div>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300" data-testid="print-tip">
                {t('list.print.tip')}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button onClick={print} data-testid="print-go">
                  {t('list.print.go')}
                </Button>
                <Button variant="secondary" onClick={() => setPrintOpen(false)}>
                  {t('common.cancel')}
                </Button>
              </div>
            </div>
          </Card>
        )}
      </div>

      <section className="list-sheet mt-4" aria-label={t(`list.title.${kind}` as Key)} data-testid="list-sheet">
        <div className="list-print-head" data-testid="list-print-head">
          <h2 data-testid="list-print-title">{t(`list.title.${kind}` as Key)}</h2>
          <p>
            <span data-testid="list-print-level">{level_}</span>
            <span aria-hidden="true"> ‧ </span>
            <span data-testid="list-print-date">{t('list.sheet.date', { date })}</span>
            <span aria-hidden="true"> ‧ </span>
            <span>{t('list.sheet.count', { n: shown.length })}</span>
          </p>
        </div>

        {docs.length === 0 ? null : shown.length === 0 ? (
          <p className="rounded-2xl surface p-6 text-center text-slate-600 dark:text-slate-300" data-testid="list-empty">
            {t('list.empty')}
          </p>
        ) : (
          <div className="list-wrap overflow-x-auto rounded-2xl surface" data-testid="list-table-wrap">
            <table
              data-testid="list-table"
              data-kind={kind}
              className={`list-table w-full border-collapse text-left ${compactSheet ? 'list-compact' : ''} ${anyBlank ? 'list-test' : ''}`}
            >
              <thead className="bg-slate-100 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <tr>
                  {head('')}
                  {compactSheet && head('b')}
                </tr>
              </thead>
              <tbody>
                {compactSheet
                  ? pairRows(visible).map(([a, b]) => (
                      <tr key={a.id} data-testid="list-row" className="border-t border-slate-200 dark:border-slate-700">
                        {body(a, '')}
                        {body(b, 'b')}
                      </tr>
                    ))
                  : visible.map((r) => (
                      <tr key={r.id} data-testid="list-row" data-id={r.id} className="border-t border-slate-200 dark:border-slate-700">
                        {body(r, '')}
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        )}
        {visible.length < shown.length && (
          <div className="mt-3 text-center print:hidden">
            <Button variant="secondary" onClick={() => setLimit((n) => n + PAGE)} data-testid="list-more">
              {t('list.more', { n: Math.min(PAGE, shown.length - visible.length) })}
            </Button>
          </div>
        )}
      </section>
    </div>
  )
}

/** The links that open a list from the Learn page and the level pages. */

