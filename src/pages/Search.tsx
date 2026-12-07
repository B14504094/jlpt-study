import { useDeferredValue, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { useAllData, type AllData } from '../data/index.ts'
import { useT } from '../i18n/index.ts'
import { buildSearchIndex, search } from '../lib/search.ts'
import { CrossIcon, SearchIcon } from '../components/icons.tsx'
import { GrammarRow, VocabCard } from '../components/items.tsx'
import { Chip, PageHeader } from '../components/ui.tsx'
import { Loaded, SectionTitle } from './common.tsx'

const LIMIT = 50

export function SearchPage() {
  const t = useT()
  const state = useAllData()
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
      <Loaded state={state}>{(all) => <Results all={all} query={query} />}</Loaded>
    </div>
  )
}

function Results({ all, query }: { all: AllData; query: string }) {
  const t = useT()
  const index = useMemo(() => buildSearchIndex(all.vocab.values(), all.grammar.values()), [all])
  const deferred = useDeferredValue(query)
  const result = useMemo(() => search(index, deferred, LIMIT), [index, deferred])

  if (!deferred.trim()) return <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">{t('search.hint')}</p>
  if (result.vocab.length === 0 && result.grammar.length === 0) {
    return (
      <p className="mt-6 text-center text-slate-600 [overflow-wrap:anywhere] dark:text-slate-300" data-testid="search-none">
        {t('search.none', { q: deferred.trim() })}
      </p>
    )
  }
  return (
    <div data-testid="search-results">
      {result.more && <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">{t('search.more', { n: LIMIT })}</p>}
      {result.grammar.length > 0 && (
        <>
          <SectionTitle>{t('search.grammar')}</SectionTitle>
          <div className="grid gap-2.5">
            {result.grammar.map((p) => (
              <GrammarRow key={p.id} point={p} badge={<Chip>{p.level}</Chip>} />
            ))}
          </div>
        </>
      )}
      {result.vocab.length > 0 && (
        <>
          <SectionTitle>{t('search.vocab')}</SectionTitle>
          <div className="grid gap-2.5">
            {result.vocab.map((v) => (
              <VocabCard key={v.id} item={v} badge={<Chip>{v.level}</Chip>} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
