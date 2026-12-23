/**
 * What an answer brings: right or wrong, the translation, one short reason; everything else is under 更多. It hangs in
 * the room under the question (Stage.tsx) and never moves it.
 */
import { useEffect, useId, useRef, type ReactNode, type Ref } from 'react'
import type { GrammarPoint, Localized, VocabItem } from '../data/schema.ts'
import { labelled, useLang, useT, type Lang } from '../i18n/index.ts'
import { stripFurigana, wordFurigana } from '../lib/furigana.ts'
import { meaningText } from '../lib/questions.ts'
import { taiwanForm } from '../lib/taiwanForms.ts'
import type { Question } from '../lib/types.ts'
import { useSettings } from '../store/settings.ts'
import { CheckIcon, CrossIcon } from './icons.tsx'
import { GrammarBrief, VocabCard } from './items.tsx'
import { Ja } from './Ja.tsx'
import { Loc } from './Loc.tsx'
import { SpotFix, builtSentence, completedSentence, spotFixed } from './questions.tsx'
import { Squares } from './Squares.tsx'
import { Button } from './ui.tsx'

/** An explanation of at most this many characters is the short reason itself; a longer one goes under 更多. */
const SHORT = { en: 130, zhHant: 60 }
const isBrief = (x: Localized, lang: Lang, times = 1) =>
  lang === 'en' ? stripFurigana(x.en).length <= SHORT.en * times : stripFurigana(x.zhHant).length <= SHORT.zhHant * times
/** The first sentence of an explanation, when it is short enough to be the reason (longer when it is all there is). */
function firstSentence(x: Localized, lang: Lang, only: boolean): Localized | undefined {
  const s = { en: x.en.split(/(?<=[.!?]["”)]?)\s/)[0], zhHant: x.zhHant.split(/(?<=[。！？])(?![」』）])/)[0] }
  return isBrief(s, lang, only ? 2 : 1) ? s : undefined
}

/** An explanation outside a practice run (a passage, a test looked through): its first sentence, the rest under More. */
export function Reason({ text, children }: { text: Localized; children?: ReactNode }) {
  const t = useT()
  const lang = useLang()
  const whole = isBrief(text, lang)
  const brief = whole ? text : firstSentence(text, lang, true)
  return (
    <>
      {brief && <Loc text={brief} block className="measure mt-2" />}
      {(!whole || children) && (
        <details className="more">
          <summary>{t('common.more')}</summary>
          <div className="grid gap-3 pb-2 pt-1">
            {!whole && <Loc text={text} block className="measure" />}
            {children}
          </div>
        </details>
      )}
    </>
  )
}

/** Right or wrong: an icon, a word and a colour. */
export function Verdict({ correct, id, ref }: { correct: boolean; id?: string; ref?: Ref<HTMLParagraphElement> }) {
  const t = useT()
  return (
    <p ref={ref} id={id} className="verdict scroll-mb-28" data-right={correct}>
      {correct ? <CheckIcon /> : <CrossIcon />}
      {t(correct ? 'practice.correct' : 'practice.wrong')}
    </p>
  )
}

export function Feedback({
  q,
  correct,
  typed,
  item,
  point,
  card,
  last,
  onNext,
  children,
}: {
  q: Question
  correct: boolean
  /** What was typed (a typed question), or the number of slips (a traced one). */
  typed: string
  item?: VocabItem
  point?: GrammarPoint
  /** A card for what is neither a word nor a grammar point (a kanji). */
  card?: ReactNode
  last: boolean
  onNext: () => void
  /** Quiet links at the end. */
  children?: ReactNode
}) {
  const t = useT()
  const lang = useLang()
  const reader = useSettings((s) => s.reader)
  const verdictId = useId()
  const verdict = useRef<HTMLParagraphElement>(null)
  const nextButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    nextButton.current?.focus({ preventScroll: true })
    // Nothing moves, unless the question fills the screen and the verdict would be out of sight.
    verdict.current?.scrollIntoView({ behavior: 'instant', block: 'nearest' })
  }, [])

  // Sentence building and error spotting show the translation in the question itself.
  const translation = 'translation' in q && q.kind !== 'build' && q.kind !== 'spot' ? q.translation : undefined
  // The translation of a whole conversation is not read at a glance.
  const long = q.kind === 'mc' && !!q.clip
  // A word that was only heard is shown now, with its meaning (or, for a sentence, in full).
  const heard = q.kind === 'type' && !!q.audio && q.input !== 'digits'
  const explain = (q.kind === 'mc' || q.kind === 'type') && q.explain ? q.explain : undefined
  // The whole sentence, where the question itself does not show it filled in.
  const sentence = q.kind === 'order' ? completedSentence(q) : q.kind === 'build' && !correct ? builtSentence(q) : q.kind === 'mc' ? clauseSentence(q) : undefined
  const passage = q.kind === 'mc' ? q.passage : undefined

  // Readers of Chinese: the two spellings, or the two meanings, side by side.
  const spelling = reader === 'chinese' && q.kind === 'mc' && q.variant === 'kanjiWrite' ? q.options[q.answer] : undefined
  const ja = spelling?.t === 'ja' ? stripFurigana(spelling.furi) : ''
  const tw = taiwanForm(ja)
  const differs = [...ja].flatMap((c, i) => (c === [...tw][i] ? [] : [i]))
  // One comparison at a time: a spelling question is about the spelling (the meanings are under More).
  const trap = reader === 'chinese' && item && differs.length === 0 ? item.checked?.ff : undefined
  const versus = differs.length > 0 || !!trap

  const whole = !!explain && isBrief(explain, lang)
  const brief = whole ? explain : explain && firstSentence(explain, lang, !item && !point && !versus)
  const more = !!(explain && !whole) || (long && !!translation) || !!item || !!point || !!card || !!passage

  return (
    <>
      <div className="feedback" data-testid="feedback" data-correct={correct}>
        <Verdict ref={verdict} id={verdictId} correct={correct} />

        {q.kind === 'type' && (
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2" data-testid="type-answer" data-reading={q.reading}>
            <span className="text-soft">{labelled(lang, t('practice.answer'))}</span>
            {q.input === 'romaji' ? (
              <span className="text-ex font-semibold">{q.accept?.[0]}</span>
            ) : q.input === 'digits' ? (
              <span className="text-ex font-semibold">
                {q.reading} <Ja text={q.word} className="font-normal" />
              </span>
            ) : (
              <Ja text={heard ? q.reading : (q.answer ?? q.reading)} furigana="always" className="text-ex font-semibold" />
            )}
          </p>
        )}
        {heard && !item && (
          <div data-testid="type-word">
            <Ja text={q.word} className="text-ex" />
          </div>
        )}
        {q.kind === 'write' && (
          <p className="mt-1" data-testid="write-result">
            {correct ? t('q.write.clean') : t('q.write.slips', { n: Number(typed) || 0 })}
          </p>
        )}
        {q.kind === 'parts' && (
          <p lang="ja" className="mt-1 text-title" data-testid="parts-result">
            {q.answer.map((i) => q.tiles[i]).join(' + ')} → <span className="font-semibold">{q.char}</span>
          </p>
        )}
        {q.kind === 'spot' && <SpotFix q={q} />}
        {sentence && <Ja text={sentence} block className="mt-1 text-ex" />}
        {translation && !long && <Loc text={translation} block className="mt-1" />}

        {differs.length > 0 && (
          <Versus
            left={[t('practice.compare.jaForm'), <Squares key="ja" text={ja} tight lit={differs} tappable={false} />]}
            right={[t('practice.compare.twForm'), <Squares key="tw" text={tw} tight lit={differs} tappable={false} chinese />]}
          />
        )}
        {trap && item && (
          <>
            <Ja text={wordFurigana(item.word, item.reading)} block className="mt-2 text-ex font-semibold" />
            <Versus
              left={[t('practice.compare.ja'), <Loc key="ja" text={meaningText(item)} className="font-semibold" />]}
              right={[t('practice.compare.zh'), <Loc key="zh" text={trap} className="font-semibold" />]}
            />
          </>
        )}

        {brief ? (
          <div className="measure mt-2" data-testid={whole ? 'explain' : undefined}>
            <Loc text={brief} block />
          </div>
        ) : versus ? null : point ? (
          <p className="mt-2">
            <span lang="ja" className="mr-3 font-semibold">
              {point.pattern}
            </span>
            <Loc text={point.meaning} />
          </p>
        ) : item ? (
          <p className="mt-2" data-testid={heard ? 'type-word' : undefined}>
            <Ja text={wordFurigana(item.word, item.reading)} className="mr-3 font-semibold" />
            <Loc text={meaningText(item)} />
          </p>
        ) : null}

        {more && (
          <details className="more">
            <summary>{t('common.more')}</summary>
            <div className="grid gap-3 pt-2">
              {explain && !whole && (
                <div className="measure" data-testid="explain">
                  <Loc text={explain} block />
                </div>
              )}
              {q.kind === 'spot' && <Ja text={spotFixed(q)} block className="text-ex" />}
              {long && translation && <Loc text={translation} block className="measure whitespace-pre-line" />}
              {passage && <Loc text={passage.translation} block className="measure whitespace-pre-line" />}
              {item ? <VocabCard item={item} detailLink={false} plain headless={!brief} /> : point ? <GrammarBrief point={point} headless={!brief && !versus} /> : card}
            </div>
          </details>
        )}
        {children}
      </div>
      <div className="stage-next">
        <Button ref={nextButton} className="w-full lg:w-52" onClick={onNext} data-testid="next" aria-describedby={verdictId}>
          {t(last ? 'practice.results' : 'common.next')}
        </Button>
      </div>
    </>
  )
}

/** The sentence of a question whose blank only shows the number of the answer (long options). */
function clauseSentence(q: Extract<Question, { kind: 'mc' }>): string | undefined {
  const o = q.options[q.answer]
  return o.t === 'ja' && [...stripFurigana(o.furi)].length > 7 ? completedSentence(q) : undefined
}

/** Two things to compare, side by side, each with its label. */
function Versus({ left, right }: { left: [string, ReactNode]; right: [string, ReactNode] }) {
  return (
    <dl className="versus" data-testid="versus">
      {[left, right].map(([label, value]) => (
        <div key={label}>
          <dt className="text-sm text-soft">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
