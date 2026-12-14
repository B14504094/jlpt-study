import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { loadKanjiLesson, loadSearchIndex, loadVocabLesson, useLoad } from '../data/index.ts'
import type { Kanji, Level, TopicId, VocabItem } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { readingsOf, search, type SearchDoc, type SearchIndex, type SearchResult } from '../lib/search.ts'
import { ChevronRight, CrossIcon, SearchIcon } from '../components/icons.tsx'
import { GrammarRow, VocabCard } from '../components/items.tsx'
import { Loc, Name } from '../components/Loc.tsx'
import { KanjiRow } from '../components/study.tsx'
import { Chip, PageHeader } from '../components/ui.tsx'
import { Loaded, SectionTitle } from './common.tsx'
import { topicTitle } from './Topic.tsx'

const LIMIT = 50

export function SearchPage() {
  const t = useT()
  // The compact index (five small files), loaded when the page opens: not every lesson of every level.
  const state = useLoad('search-index', loadSearchIndex)
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  return (
    <div>
      <PageHeader title={t('search.title')} />
      <label className="relative block">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-slate-400">
          <SearchIcon />
        </span>
        <input
          type="search"
          value={query}
          onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })}
          placeholder={t('search.placeholder')}
          aria-label={t('search.title')}
          autoFocus
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          data-testid="search-input"
          className="h-12 w-full appearance-none rounded-2xl border border-slate-300 bg-white pl-11 pr-12 text-lg outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 dark:border-slate-700 dark:bg-slate-900 dark:focus:ring-indigo-900 [&::-webkit-search-cancel-button]:appearance-none"
        />
        {/* Our own clear button: the browser's is tiny and dim on a dark field. */}
        {query && (
          <button
            type="button"
            onClick={() => setParams({}, { replace: true })}
            aria-label={t('search.clear')}
            data-testid="search-clear"
            className="absolute right-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <CrossIcon />
          </button>
        )}
      </label>
      {query.trim() ? (
        <Loaded state={state}>
          {({ index, missing }) => (
            <>
              {missing.length > 0 && (
                <p role="status" className="mb-3 text-sm text-slate-600 dark:text-slate-300" data-testid="search-missing">
                  {t('search.missing', { levels: missing.join(t('offline.sep')) })}
                </p>
              )}
              <Results index={index} query={query} />
            </>
          )}
        </Loaded>
      ) : (
        <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">{t('search.hint')}</p>
      )}
    </div>
  )
}

/** How long the results must stay the same before their words and kanji are loaded (not on every keystroke). */
const DETAIL_DELAY = 250

/**
 * The full words and kanji of the results shown, by id: their lessons are loaded once the results settle. Until
 * then a result shows what the index has.
 */
function useDetails(result: SearchResult) {
  const [vocab, setVocab] = useState<ReadonlyMap<string, VocabItem>>(() => new Map())
  const [kanji, setKanji] = useState<ReadonlyMap<string, Kanji>>(() => new Map())
  useEffect(() => {
    const lessons = (docs: SearchDoc[], have: ReadonlyMap<string, unknown>) => {
      const out = new Map<string, [Level, number]>()
      for (const d of docs) if (!have.has(d.id) && d.lesson !== undefined) out.set(`${d.level}:${d.lesson}`, [d.level, d.lesson])
      return [...out.values()]
    }
    const v = lessons(result.vocab, vocab)
    const k = lessons(result.kanji, kanji)
    if (!v.length && !k.length) return
    let alive = true
    const add = <T extends { id: string }>(set: (f: (m: ReadonlyMap<string, T>) => ReadonlyMap<string, T>) => void) => (lists: T[][]) => {
      if (alive) set((m) => new Map([...m, ...lists.flat().map((x) => [x.id, x] as const)]))
    }
    const timer = setTimeout(() => {
      Promise.all(v.map(([l, n]) => loadVocabLesson(l, n))).then(add(setVocab), () => {})
      Promise.all(k.map(([l, n]) => loadKanjiLesson(l, n))).then(add(setKanji), () => {})
    }, DETAIL_DELAY)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [result]) // eslint-disable-line react-hooks/exhaustive-deps
  return { vocab, kanji }
}

function Results({ index, query }: { index: SearchIndex; query: string }) {
  const t = useT()
  const deferred = useDeferredValue(query)
  const result = useMemo(() => search(index, deferred, LIMIT), [index, deferred])
  const details = useDetails(result)

  if (!deferred.trim()) return <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">{t('search.hint')}</p>
  if (!result.vocab.length && !result.grammar.length && !result.kanji.length && !result.topics.length) {
    return (
      <p className="mt-6 text-center text-slate-600 [overflow-wrap:anywhere] dark:text-slate-300" data-testid="search-none">
        {t('search.none', { q: deferred.trim() })}
      </p>
    )
  }
  const section = (title: string, docs: SearchDoc[], testid: string, row: (d: SearchDoc) => ReactNode) =>
    docs.length > 0 && (
      <section data-testid={testid}>
        <SectionTitle>{title}</SectionTitle>
        <div className="grid gap-2.5">{docs.map((d) => <div key={d.id}>{row(d)}</div>)}</div>
      </section>
    )
  const kanji = section(t('search.kanji'), result.kanji, 'search-kanji', (d) => {
    const k = details.kanji.get(d.id)
    return k ? <KanjiRow kanji={k} /> : <IndexRow doc={d} to={`/kanji/${d.id}`} />
  })
  // A kanji searched for itself comes first, before the words written with it.
  const kanjiFirst = result.kanji[0]?.text === deferred.trim()
  return (
    <div data-testid="search-results">
      {result.more && <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">{t('search.more', { n: LIMIT })}</p>}
      {kanjiFirst && kanji}
      {section(t('search.grammar'), result.grammar, 'search-grammar', (d) => (
        <GrammarRow point={{ id: d.id, pattern: d.text, meaning: { en: d.en[0], zhHant: d.zh[0] } }} badge={<Chip>{d.level}</Chip>} />
      ))}
      {section(t('search.vocab'), result.vocab, 'search-vocab', (d) => {
        const item = details.vocab.get(d.id)
        return item ? <VocabCard item={item} badge={<Chip>{d.level}</Chip>} /> : <IndexRow doc={d} to={`/word/${d.id}`} />
      })}
      {!kanjiFirst && kanji}
      {section(t('search.topics'), result.topics, 'search-topics', (d) => (
        <TopicRow doc={d} />
      ))}
    </div>
  )
}

const meaningOf = (d: SearchDoc) => ({ en: d.en.join('; '), zhHant: d.zh.join('；') })

/** A word or kanji as the index has it, until its full card is loaded. */
function IndexRow({ doc, to }: { doc: SearchDoc; to: string }) {
  const reading = readingsOf(doc).filter((r) => r !== doc.text).join('・')
  return (
    <Link
      to={to}
      data-testid="search-index-row"
      className="flex items-center gap-3 rounded-2xl surface p-4 hover:border-indigo-300 dark:hover:border-indigo-700"
    >
      <div className="min-w-0 flex-1">
        <div lang="ja" className="text-xl font-semibold">
          {doc.text}
        </div>
        {reading && (
          <div lang="ja" className="truncate text-sm text-slate-600 dark:text-slate-400">
            {reading}
          </div>
        )}
        <Loc text={meaningOf(doc)} block className="text-sm text-slate-600 dark:text-slate-300" />
      </div>
      <Chip>{doc.level}</Chip>
      <ChevronRight className="shrink-0 text-slate-400" />
    </Link>
  )
}

/** A topic page or one of its sections. */
function TopicRow({ doc }: { doc: SearchDoc }) {
  const [topic, sectionId] = doc.id.slice('topic:'.length).split('#')
  const page = topicTitle(topic as TopicId)
  return (
    <Link
      to={`/topic/${topic}?level=${doc.level}${sectionId ? `#${sectionId}` : ''}`}
      data-testid="search-topic-row"
      className="flex items-center gap-3 rounded-2xl surface p-4 hover:border-indigo-300 dark:hover:border-indigo-700"
    >
      <div className="min-w-0 flex-1">
        {sectionId && page && <Name text={page.title} block className="text-xs font-semibold text-slate-600 dark:text-slate-400" />}
        <Name text={{ en: doc.en[0], zhHant: doc.zh[0] }} block className="font-semibold" />
      </div>
      <Chip>{doc.level}</Chip>
      <ChevronRight className="shrink-0 text-slate-400" />
    </Link>
  )
}
