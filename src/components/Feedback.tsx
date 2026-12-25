/**
 * What an answer brings: right or wrong, a comparison, the translation, one short reason; everything else is under 更多.
 * On a computer it hangs in the room under the question; on a phone it rises from the bottom of the screen, no higher
 * than the end of the sentence. It never moves the question (Stage.tsx).
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { type GrammarPoint, type Localized, type VocabItem } from '../data/schema.ts'
import { labelled, useLang, useT, type Lang } from '../i18n/index.ts'
import { stripFurigana, wordFurigana } from '../lib/furigana.ts'
import { meaningText } from '../lib/questions.ts'
import { taiwanForm } from '../lib/taiwanForms.ts'
import type { Question, Txt } from '../lib/types.ts'
import { useSettings } from '../store/settings.ts'
import { Reaction } from './Buddy.tsx'
import { CheckIcon, CrossIcon, SkipIcon } from './icons.tsx'
import { GrammarBrief, VocabCard } from './items.tsx'
import { Ja } from './Ja.tsx'
import { Loc, TxtView } from './Loc.tsx'
import { SpotFix, builtSentence, spotFixed } from './questions.tsx'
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

/** How a question ended. A skipped one is neither right nor wrong. */
export type Outcome = boolean | 'skipped'

/** Right, wrong or skipped: an icon, a word and a colour. */
export function Verdict({ outcome, id, ref }: { outcome: Outcome; id?: string; ref?: Ref<HTMLParagraphElement> }) {
  const t = useT()
  return (
    <p ref={ref} id={id} className="verdict" data-right={outcome === 'skipped' ? undefined : outcome}>
      {outcome === 'skipped' ? <SkipIcon /> : outcome ? <CheckIcon /> : <CrossIcon />}
      {t(outcome === 'skipped' ? 'practice.skipped' : outcome ? 'practice.correct' : 'practice.wrong')}
    </p>
  )
}

/** Where the sentence of a question ends on the screen: the feedback of a phone does not rise above it. */
function sentenceEnd(group: Element | null | undefined): number {
  const answers = group?.querySelector('.answers')
  if (answers) return answers.getBoundingClientRect().top - 16
  const own = group?.querySelector('.typed, .spot, [data-testid="build-answer"], [data-testid="parts-prompt"], .q-word, .pattern')
  return own ? own.getBoundingClientRect().bottom + 8 : 0
}

/** The right one of the choices of a question. */
const rightChoice = (q: Question): Txt | undefined => (q.kind === 'mc' ? q.options[q.answer] : q.kind === 'order' ? { t: 'ja', furi: q.pieces[q.answer] } : undefined)
const same = (a: Txt | undefined, b: Localized) => a?.t === 'loc' && a.text.en === b.en && a.text.zhHant === b.zhHant

export function Feedback({
  q,
  outcome,
  typed,
  item,
  point,
  card,
  last,
  onNext,
  children,
}: {
  q: Question
  outcome: Outcome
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
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    nextButton.current?.focus({ preventScroll: true })
    // On a computer nothing moves, unless the question fills the screen and the verdict would be out of sight.
    if (getComputedStyle(panel.current!).position !== 'fixed') verdict.current?.scrollIntoView({ behavior: 'instant', block: 'nearest' })
  }, [])
  // The right choice is not in sight: behind the panel of a phone, or scrolled away.
  const [covered, setCovered] = useState(false)
  // The panel of a phone: up to the end of the sentence, but always with the result and the translation in sight. The
  // page grows by its height, so the answers behind it can be scrolled to.
  useLayoutEffect(() => {
    const box = panel.current!
    const stage = box.closest<HTMLElement>('.stage')
    if (!stage || getComputedStyle(box).position !== 'fixed') return
    const last = [...box.querySelectorAll('[data-needed]')].at(-1) ?? verdict.current!
    const needed = last.getBoundingClientRect().bottom - box.getBoundingClientRect().top + 12 + (box.lastElementChild as HTMLElement).offsetHeight
    const free = window.innerHeight - sentenceEnd(stage.querySelector('.stage-group'))
    box.style.setProperty('--panel-max', `${Math.round(Math.max(needed, Math.min(free, window.innerHeight * 0.7)))}px`)
    stage.style.setProperty('--panel', `${box.offsetHeight}px`)
    const answer = stage.querySelector('.answer[data-correct="true"]')?.getBoundingClientRect()
    if (answer && (answer.bottom > window.innerHeight - box.offsetHeight || answer.top < 0)) setCovered(true)
    return () => void stage.style.removeProperty('--panel')
  }, [covered])

  // Sentence building and error spotting show the translation in the question itself.
  const translation = 'translation' in q && q.kind !== 'build' && q.kind !== 'spot' ? q.translation : undefined
  // The translation of a whole conversation is not read at a glance.
  const long = q.kind === 'mc' && !!q.clip
  // A word that was only heard is shown now, with its meaning (or, for a sentence, in full).
  const heard = q.kind === 'type' && !!q.audio && q.input !== 'digits'
  const explain = (q.kind === 'mc' || q.kind === 'type' || q.kind === 'spot') && q.explain ? q.explain : undefined
  // The right sentence, where the question shows the one that was built.
  const sentence = q.kind === 'build' && outcome === false ? builtSentence(q) : undefined
  const passage = q.kind === 'mc' ? q.passage : undefined

  // Readers of Chinese: the two spellings, or the two meanings, side by side.
  const spelling = reader === 'chinese' && q.kind === 'mc' && q.variant === 'kanjiWrite' ? q.options[q.answer] : undefined
  const ja = spelling?.t === 'ja' ? stripFurigana(spelling.furi) : ''
  const tw = taiwanForm(ja)
  const differs = [...ja].flatMap((c, i) => (c === [...tw][i] ? [] : [i]))
  // One comparison at a time: a spelling question is about the spelling (the meanings are under More).
  const trap = reader === 'chinese' && item && !q.drill && differs.length === 0 ? item.checked?.ff : undefined
  const versus = differs.length > 0 || !!trap

  const whole = !!explain && isBrief(explain, lang)
  const brief = whole ? explain : explain && firstSentence(explain, lang, !item && !point && !versus)
  // A right choice that is not in sight is named here, in every kind of question, unless the comparison just did it.
  const choice = covered && !(trap && item && same(rightChoice(q), meaningText(item))) && differs.length === 0 ? rightChoice(q) : undefined
  const isWord = choice?.t === 'ja' && !!item && stripFurigana(choice.furi) === item.word
  const right: Txt | undefined = isWord ? { t: 'ja', furi: wordFurigana(item.word, item.reading) } : choice
  const more = !!(explain && !whole) || (long && !!translation) || !!item || !!point || !!card || !!passage

  return (
    <div ref={panel} className="panel" data-testid="panel">
      <div className="feedback" data-testid="feedback" data-correct={outcome}>
        <Reaction outcome={outcome}>
          <Verdict ref={verdict} id={verdictId} outcome={outcome} />
        </Reaction>

        {differs.length > 0 && (
          <Versus
            left={[t('practice.compare.jaForm'), <Squares key="ja" text={ja} tight lit={differs} tappable={false} />]}
            right={[t('practice.compare.twForm'), <Squares key="tw" text={tw} tight lit={differs} tappable={false} chinese />]}
          />
        )}
        {trap && item && (
          <Versus
            left={[t('practice.compare.ja'), <Loc key="ja" text={meaningText(item)} className="font-semibold" />]}
            right={[t('practice.compare.zh'), <Loc key="zh" text={trap} className="font-semibold" />]}
          />
        )}
        {right && (
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2" data-testid="right-answer" data-needed>
            <span className="text-soft">{labelled(lang, t('practice.answer'))}</span>
            <TxtView value={right} className={right.t === 'ja' ? 'text-ex font-semibold' : 'font-semibold'} tappable={false} />
          </p>
        )}
        {(q.kind === 'match' || q.kind === 'memory') && (
          <dl className="mt-2 grid max-w-xl grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1" data-testid="pairs">
            {q.pairs.map((p) => (
              <div key={p.itemId} className="contents">
                <dt>
                  <TxtView value={p.left} className="font-semibold" />
                </dt>
                <dd>
                  <TxtView value={p.right} />
                </dd>
              </div>
            ))}
          </dl>
        )}
        {/* (The answer of a typed blank stands in its sentence.) */}
        {q.kind === 'type' && q.variant !== 'cloze' && (
          <p data-needed className="mt-1 flex flex-wrap items-baseline gap-x-2" data-testid="type-answer" data-reading={q.reading}>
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
        {q.kind === 'write' && outcome !== 'skipped' && (
          <p className="mt-1" data-testid="write-result" data-needed>
            {outcome ? t('q.write.clean') : t('q.write.slips', { n: Number(typed) || 0 })}
          </p>
        )}
        {q.kind === 'parts' && (
          <p lang="ja" className="mt-1 text-title" data-testid="parts-result">
            {q.answer.map((i) => q.tiles[i]).join(' + ')} → <span className="font-semibold">{q.char}</span>
          </p>
        )}
        {q.kind === 'spot' && <SpotFix q={q} />}
        {sentence && <Ja text={sentence} block className="mt-1 text-ex" />}
        {q.kind === 'mc' && q.said && <Ja text={q.said} block className="mt-1 text-ex" />}
        {translation && !long && (
          <div data-needed data-testid="translation">
            <Loc text={translation} block className="mt-1" />
          </div>
        )}
        {trap && item && <Ja text={wordFurigana(item.word, item.reading)} block className="mt-1 text-ex font-semibold" />}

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
            {/* (Not what the line of the answer has said already.) */}
            {!isWord && <Ja text={wordFurigana(item.word, item.reading)} className="mr-3 font-semibold" />}
            {!same(right, meaningText(item)) && <Loc text={meaningText(item)} />}
          </p>
        ) : null}

        <div className="feedback-foot">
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
      </div>
      <div className="stage-next">
        <Button ref={nextButton} className="w-full lg:w-52" onClick={onNext} data-testid="next" aria-describedby={verdictId}>
          {t(last ? 'practice.results' : 'common.next')}
        </Button>
      </div>
    </div>
  )
}

/** Two things to compare, side by side, each with its label. */
function Versus({ left, right }: { left: [string, ReactNode]; right: [string, ReactNode] }) {
  return (
    <dl className="versus" data-testid="versus" data-needed>
      {[left, right].map(([label, value]) => (
        <div key={label}>
          <dt className="text-sm text-soft">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
