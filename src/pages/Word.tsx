import { Link, useParams } from 'react-router'
import { conjReference as ref } from '../data/conjugation.ts'
import { levelOfId, loadVocabItem, useLoad } from '../data/index.ts'
import { LEVELS, type VocabItem } from '../data/schema.ts'
import { useT } from '../i18n/index.ts'
import { isVerbGroup, looksIchidan } from '../lib/conjugate.ts'
import { groupReason } from '../lib/conjDrill.ts'
import { conjugableOf, type Conjugable } from '../lib/wordClass.ts'
import { ConjTable } from '../components/conj.tsx'
import { ChevronRight } from '../components/icons.tsx'
import { ExampleLine, WordNotes, WordReading, targetMark } from '../components/items.tsx'
import { LessonEnd } from '../components/lesson.tsx'
import { Loc, Name } from '../components/Loc.tsx'
import { WordSquares } from '../components/Squares.tsx'
import { EmptyState, PageHeader, SpeakButton, btn } from '../components/ui.tsx'
import { wordFurigana } from '../lib/furigana.ts'
import { meaningText } from '../lib/meaning.ts'
import { Loaded, NotFound } from './common.tsx'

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
          <EmptyState
            action={
              <Link to="/" className={btn('secondary')}>
                {t('common.goHome')}
              </Link>
            }
          >
            <p>{t('conj.word.notFound')}</p>
          </EmptyState>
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
    <div className="word-forms">
      <h3 className="font-semibold" data-testid="word-group">
        <Name text={name} />
      </h3>
      {word.group === 1 && looksIchidan(word.reading) && <p className="mt-1 font-semibold">{t('conj.word.lookalike')}</p>}
      {reason && (
        <div className="measure mt-1 flex gap-1.5 text-soft" data-testid="word-group-reason">
          {noteAbove && (
            <span className="text-act" aria-hidden="true">
              ※
            </span>
          )}
          <Loc text={reason} block />
        </div>
      )}
      <div className="mt-3">
        <ConjTable word={word} noteAbove={noteAbove} />
      </div>
    </div>
  )
}

/** The word, how it is read, what it means and a sentence; then its forms, when it has any. */
function WordBody({ item }: { item: VocabItem }) {
  const t = useT()
  const suffix = item.word.includes('〜')
  const asVerb = suffix || item.verbGroup === undefined ? undefined : conjugableOf(item, 'verb')
  const asAdj = suffix || item.adjType === undefined ? undefined : conjugableOf(item, 'adj')
  const conjugates = asVerb || asAdj
  return (
    <article data-testid="word-page">
      <PageHeader
        name={item.word}
        width={`calc(${[...item.word].length} * 4.5rem + 2px)`}
        title={
          <span className="page-word">
            <WordSquares text={wordFurigana(item.word, item.reading)} />
          </span>
        }
        back={`/level/${item.level}/vocab/${item.lesson}`}
        right={<SpeakButton text={item.reading} className="-mr-2 sm:mx-1" />}
      />
      <div className="entry entry-own">
        <div className="entry-head">
          <WordReading item={item} />
          <Loc text={meaningText(item)} block className="entry-mean" />
          <WordNotes item={item} />
        </div>
        <div className="entry-body">
          <ExampleLine
            className="entry-ex"
            furigana={item.example.furigana}
            translation={{ en: item.example.en, zhHant: item.example.zhHant }}
            mark={targetMark(item.example.ja, item.example.target)}
            level={item.level}
          />
        </div>
      </div>
      {conjugates && (
        <section className="page-part" data-testid="word-forms">
          <h2>{t('conj.table.title')}</h2>
          {asVerb && <Forms word={asVerb} />}
          {asAdj && <Forms word={asAdj} />}
          <Link to="/conjugation" className="mt-2 inline-flex min-h-11 items-center gap-1 font-semibold text-act">
            {t('conj.home.reference')}
            <ChevronRight />
          </Link>
        </section>
      )}
      <LessonEnd practice={`/practice/${item.level}/vocab/${item.lesson}`}>
        {conjugates && (
          <Link to="/conjugation/drill" className={btn('secondary')}>
            {t('conj.drill')}
          </Link>
        )}
      </LessonEnd>
    </article>
  )
}
