import { Fragment, useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { loadKanjiLesson, loadSearchIndex, loadVocabLesson, useLoad } from '../data/index.ts'
import type { Kanji, Level, TopicId, VocabItem } from '../data/schema.ts'
import { useLang, useT } from '../i18n/index.ts'
import type { FoundForm } from '../lib/findForm.ts'
import { readingsOf, search, type SearchDoc, type SearchIndex, type SearchList, type SearchResult } from '../lib/search.ts'
import { topicFits } from '../lib/topicReader.ts'
import { useSettings } from '../store/settings.ts'
import { ChevronRight, CrossIcon, SearchIcon } from '../components/icons.tsx'
import { GrammarRow, VocabCard } from '../components/items.tsx'
import { LangText, Loc, Name } from '../components/Loc.tsx'
import { KanjiRow } from '../components/study.tsx'
import { Chip, EmptyState, PageHeader, Part } from '../components/ui.tsx'
import { Loaded } from './common.tsx'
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
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-soft">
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
          className="h-12 w-full appearance-none rounded-sm border border-edge bg-sheet pl-11 pr-12 text-lg outline-none focus:border-act focus:ring-2 focus:ring-act [&::-webkit-search-cancel-button]:appearance-none"
        />
        {/* Our own clear button: the browser's is tiny and dim on a dark field. */}
        {query && (
          <button
            type="button"
            onClick={() => setParams({}, { replace: true })}
            aria-label={t('search.clear')}
            data-testid="search-clear"
            className="absolute right-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-sm text-soft hover:bg-wash"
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
                <p role="status" className="mb-3 text-sm text-soft" data-testid="search-missing">
                  {t('search.missing', { levels: missing.join(t('offline.sep')) })}
                </p>
              )}
              <Results index={index} query={query} />
            </>
          )}
        </Loaded>
      ) : (
        <p className="measure mt-4 text-soft">{t('search.hint')}</p>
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
  const reader = useSettings((s) => s.reader)
  const result = useMemo(() => {
    const found = search(index, deferred, LIMIT)
    // (A topic about Chinese words is only for readers of Chinese.)
    return { ...found, topics: found.topics.filter((d) => topicFits(topicTitle(topicIdOf(d)), reader)) }
  }, [index, deferred, reader])
  const details = useDetails(result)

  if (!deferred.trim()) return <p className="measure mt-4 text-soft">{t('search.hint')}</p>
  if (!result.vocab.length && !result.grammar.length && !result.kanji.length && !result.topics.length) {
    return (
      <div className="mt-6">
        <EmptyState>
          <p className="[overflow-wrap:anywhere]" data-testid="search-none">
            {t('search.none', { q: deferred.trim() })}
          </p>
          <p>{t('search.hint')}</p>
        </EmptyState>
      </div>
    )
  }
  const section = (title: string, docs: SearchDoc[], testid: string, row: (d: SearchDoc) => ReactNode) =>
    docs.length > 0 && (
      <Part key={testid} title={title} data-testid={testid}>
        <div className="item-rows">{docs.map((d) => <div key={d.id}>{row(d)}</div>)}</div>
      </Part>
    )
  const sections: Record<SearchList, () => ReactNode> = {
    vocab: () =>
      section(t('search.vocab'), result.vocab, 'search-vocab', (d) => {
        const item = details.vocab.get(d.id)
        const form = result.forms.get(d.id)
        return (
          <>
            {!!form?.as.length && <FormLine form={form} />}
            {item ? <VocabCard item={item} badge={<Chip>{d.level}</Chip>} /> : <IndexRow doc={d} to={`/word/${d.id}`} />}
          </>
        )
      }),
    grammar: () =>
      section(t('search.grammar'), result.grammar, 'search-grammar', (d) => (
        <GrammarRow point={{ id: d.id, pattern: d.text, meaning: { en: d.en[0], zhHant: d.zh[0] } }} badge={<Chip>{d.level}</Chip>} />
      )),
    kanji: () =>
      section(t('search.kanji'), result.kanji, 'search-kanji', (d) => {
        const k = details.kanji.get(d.id)
        return k ? <KanjiRow kanji={k} /> : <IndexRow doc={d} to={`/kanji/${d.id}`} />
      }),
    topics: () => section(t('search.topics'), result.topics, 'search-topics', (d) => <TopicRow doc={d} />),
  }
  // The section with the best match first; a kanji searched for itself before the words written with it.
  const kanjiFirst = result.kanji[0]?.text === deferred.trim()
  const order = kanjiFirst ? ['kanji' as const, ...result.order.filter((l) => l !== 'kanji')] : result.order
  return (
    <div data-testid="search-results">
      {result.more && <p className="mt-3 text-sm text-soft">{t('search.more', { n: LIMIT })}</p>}
      {order.map((list) => sections[list]())}
    </div>
  )
}

/** 「食べました」是「食べる」的ます形（禮貌體過去）。 「食べたい」是「食べる」加上〜たい（想做）。 */
function FormLine({ form: { typed, word, as } }: { form: FoundForm }) {
  const t = useT()
  const lang = useLang()
  const [before, after] = t(as.every((x) => x.ja.startsWith('〜')) ? 'search.form.with' : 'search.form', { q: typed, word, forms: '\n' }).split('\n')
  return (
    <p className="pt-3 text-sm font-semibold text-act" data-testid="search-form">
      <LangText lang={lang}>{before}</LangText>
      {as.map((x, i) => (
        <Fragment key={x.ja}>
          {i > 0 && t('search.form.or')}
          {/* The name of a form stays on one line. */}
          <LangText lang={lang} className="whitespace-nowrap">
            {t('search.form.name', { ja: x.ja, name: t(x.name) })}
          </LangText>
        </Fragment>
      ))}
      {after}
    </p>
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
      className="item-row"
    >
      <div className="min-w-0 flex-1">
        <div lang="ja" className="text-xl font-semibold">
          {doc.text}
        </div>
        {reading && (
          <div lang="ja" className="truncate text-sm text-soft">
            {reading}
          </div>
        )}
        <Loc text={meaningOf(doc)} block className="text-sm text-soft" />
      </div>
      <Chip>{doc.level}</Chip>
      <ChevronRight className="shrink-0 text-soft" />
    </Link>
  )
}

const topicIdOf = (d: SearchDoc) => d.id.slice('topic:'.length).split('#')[0] as TopicId

/** A topic page or one of its sections. */
function TopicRow({ doc }: { doc: SearchDoc }) {
  const [topic, sectionId] = doc.id.slice('topic:'.length).split('#')
  const page = topicTitle(topic as TopicId)
  return (
    <Link
      to={`/topic/${topic}?level=${doc.level}${sectionId ? `#${sectionId}` : ''}`}
      data-testid="search-topic-row"
      className="item-row"
    >
      <div className="min-w-0 flex-1">
        {sectionId && page && <Name text={page.title} block className="text-xs font-semibold text-soft" />}
        <Name text={{ en: doc.en[0], zhHant: doc.zh[0] }} block className="font-semibold" />
      </div>
      <Chip>{doc.level}</Chip>
      <ChevronRight className="shrink-0 text-soft" />
    </Link>
  )
}
