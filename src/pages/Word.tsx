import { Link, useParams } from 'react-router'
import { conjReference as ref } from '../data/conjugation.ts'
import { levelOfId, loadVocabItem, useLoad } from '../data/index.ts'
import { LEVELS, type VocabItem } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { isVerbGroup, looksIchidan } from '../lib/conjugate.ts'
import { groupReason } from '../lib/conjDrill.ts'
import { conjugableOf, type Conjugable } from '../lib/wordClass.ts'
import { ConjTable } from '../components/conj.tsx'
import { VocabCard } from '../components/items.tsx'
import { Ja } from '../components/Ja.tsx'
import { Loc, Name } from '../components/Loc.tsx'
import { Card, PageHeader, btn } from '../components/ui.tsx'
import { Loaded, NotFound, SectionTitle } from './common.tsx'

export function WordPage() {
  const t = useT()
  const id = useParams().id ?? ''
  const level = /^n[1-5]-v-\d+$/.test(id) ? levelOfId(id) : undefined
  // Only the lesson that holds this word is loaded.
  const state = useLoad(level && LEVELS.includes(level) ? id : undefined, () => loadVocabItem(id))
  if (!level) return <NotFound />
  return (
    <Loaded state={state}>
      {(item) => {
        return item ? (
          <WordBody key={item.id} item={item} />
        ) : (
          <Card className="text-center">
            <p className="py-6 text-slate-600 dark:text-slate-300">{t('conj.word.notFound')}</p>
            <Link to="/" className={btn('secondary')}>
              {t('common.goHome')}
            </Link>
          </Card>
        )
      }}
    </Loaded>
  )
}

/** The forms of a word as a verb and / or as an adjective, with why it belongs to its group. */
function Forms({ word }: { word: Conjugable }) {
  const t = useT()
  const verb = isVerbGroup(word.group)
  const name = isVerbGroup(word.group) ? ref.groups[word.group - 1].name : ref.adjectives.types[word.group === 'noun' ? 'na' : word.group].name
  const reason = verb ? groupReason(word) : undefined
  // For 〜ずる verbs the reason is the exception note of the table. It is printed once, here, with the ※ of the marked forms.
  const noteAbove = reason === ref.exceptions.zuru ? ('zuru' as const) : undefined
  return (
    <Card className="mt-2.5">
      <h3 className="font-semibold" data-testid="word-group">
        <Name text={name} />
      </h3>
      {word.group === 1 && looksIchidan(word.reading) && (
        <p className="mt-1 text-sm font-semibold text-amber-700 dark:text-amber-300">{t('conj.word.lookalike')}</p>
      )}
      {reason && (
        <div className="mt-1 flex gap-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300" data-testid="word-group-reason">
          {noteAbove && (
            <span className="text-amber-600 dark:text-amber-400" aria-hidden="true">
              ※
            </span>
          )}
          <Loc text={reason} block />
        </div>
      )}
      <div className="mt-2">
        <ConjTable word={word} noteAbove={noteAbove} />
      </div>
    </Card>
  )
}

function WordBody({ item }: { item: VocabItem }) {
  const t = useT()
  const suffix = item.word.includes('〜')
  const asVerb = suffix || item.verbGroup === undefined ? undefined : conjugableOf(item, 'verb')
  const asAdj = suffix || item.adjType === undefined ? undefined : conjugableOf(item, 'adj')
  const lesson = `/level/${item.level}/vocab/${item.lesson}`
  return (
    <article data-testid="word-page">
      <PageHeader title={<Ja text={item.word} furigana="never" />} back={lesson} />
      <VocabCard item={item} detailLink={false} />

      <SectionTitle>{t('conj.table.title')}</SectionTitle>
      {asVerb && <Forms word={asVerb} />}
      {asAdj && <Forms word={asAdj} />}
      {!asVerb && !asAdj && (
        <Card>
          <p className="text-slate-600 dark:text-slate-300">{t('conj.word.none')}</p>
        </Card>
      )}

      {(asVerb || asAdj) && (
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          <Link to="/conjugation" className={btn('secondary')}>
            {t('conj.home.reference')}
          </Link>
          <Link to="/conjugation/drill" className={btn('primary')}>
            {t('conj.drill')}
          </Link>
        </div>
      )}
      <Link to={lesson} className={btn('ghost', 'mt-2 w-full')}>
        ← {t('conj.word.lesson')}
      </Link>
    </article>
  )
}
