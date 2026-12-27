import { Fragment } from 'react'
import { Link } from 'react-router'
import { conjReference } from '../data/conjugation.ts'
import type { VocabItem } from '../data/schema.ts'
import { useLang, useT, type Key } from '../i18n/index.ts'
import {
  FORM_JA,
  VERB_FORM_LEVEL,
  conjugate,
  formsFor,
  isUsedForm,
  isVerbForm,
  isVerbGroup,
  type ConjException,
  type ConjForm,
  type ConjGroup,
  type Written,
} from '../lib/conjugate.ts'
import { GROUP_KEY, describeConjItem } from '../lib/conjDrill.ts'
import { wordFurigana } from '../lib/furigana.ts'
import { meaningText } from '../lib/questions.ts'
import type { Conjugable } from '../lib/wordClass.ts'
import { Ja } from './Ja.tsx'
import { LangText, Loc } from './Loc.tsx'
import { ChevronRight } from './icons.tsx'
import { SpeakButton } from './ui.tsx'

/** A word or one of its forms, with furigana. */
export function Furi({ w, className }: { w: Written; className?: string }) {
  return <Ja text={wordFurigana(w.word, w.reading)} className={className} />
}

/** `書く → 書いて` */
export function Arrow({ from, to, className = '' }: { from: Written; to: Written; className?: string }) {
  return (
    <span className={`inline-flex flex-wrap items-baseline gap-x-1.5 ${className}`}>
      <Furi w={from} />
      <span aria-hidden="true" className="text-soft">
        →
      </span>
      <Furi w={to} className="font-semibold" />
    </span>
  )
}

/** The Japanese name of a form (て形) with its name in the learner's language. */
export function FormName({ form, className = '', gloss = true }: { form: ConjForm; className?: string; gloss?: boolean }) {
  const t = useT()
  const lang = useLang()
  return (
    <span className={`inline-flex flex-wrap items-baseline gap-x-1.5 ${className}`}>
      <span lang="ja" className="whitespace-nowrap font-ja font-semibold">
        {FORM_JA[form]}
      </span>
      {gloss && (
        <LangText lang={lang} className="text-[0.8em] font-normal text-soft">
          {t(`conj.form.${form}` as Key)}
        </LangText>
      )}
    </span>
  )
}

export function LevelChip({ level }: { level: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-sm px-2 py-0.5 text-xs font-semibold ${
        level === 'N5'
          ? 'bg-wash text-act'
          : 'bg-shade text-ink'
      }`}
    >
      {level}
    </span>
  )
}

/** "Group 1" / "い-adjective" in the learner's language. */
export function GroupName({ group }: { group: ConjGroup }) {
  const t = useT()
  const lang = useLang()
  return <LangText lang={lang}>{t(`conj.group.${group}` as Key)}</LangText>
}

/** The longest form that has room beside its name on a phone. */
const FORM_MAX = 10

/** A form is one word and stays on one line. A longer one (トレーニング‧しなかった) may break once, where its ending starts. */
function FormText({ w, base, className }: { w: Written; base: string; className?: string }) {
  const parts: Written[] = [w]
  if (w.word.length > FORM_MAX) {
    let same = 0
    while (same < base.length && base[same] === w.word[same]) same++
    const ending = w.word.length - same
    if (same > 0 && ending > 0) parts.splice(0, 1, { word: w.word.slice(0, same), reading: w.reading.slice(0, -ending) }, { word: w.word.slice(same), reading: w.reading.slice(-ending) })
  }
  return (
    <span className={className}>
      {parts.map((p) => (
        <Furi key={p.word} w={p} className="inline-block whitespace-nowrap" />
      ))}
    </span>
  )
}

/** Every form of one word: form name, level, the form with furigana, alternatives and exception notes. */
export function ConjTable({ word, levels = true, noteAbove }: { word: Conjugable; levels?: boolean; noteAbove?: ConjException }) {
  const t = useT()
  const lang = useLang()
  const byLevel = levels && isVerbGroup(word.group)
  const levelOf = (form: ConjForm | undefined) => (byLevel && form && isVerbForm(form) ? VERB_FORM_LEVEL[form] : undefined)
  const rows = formsFor(word.group).map((form, i, all) => ({
    form,
    result: isUsedForm(word.word, form, word.reading) ? conjugate(word.word, word.reading, word.group, form) : null,
    // The level is shown once, above the first form taught at that level.
    heading: levelOf(form) !== levelOf(all[i - 1]) ? levelOf(form) : undefined,
  }))
  // A note the page already prints above the table (the ※ there explains the marks) is not repeated below it.
  const exceptions = [...new Set(rows.map((r) => r.result?.exception).filter((e): e is ConjException => !!e))].filter((e) => e !== noteAbove)
  return (
    <div data-testid="conj-table">
      <table className="w-full max-w-xl border-collapse text-left">
        <tbody>
          {rows.map(({ form, result, heading }, i) => (
            <Fragment key={form}>
              {heading && (
                <tr>
                  <th colSpan={3} scope="colgroup" className={`pb-1.5 text-xs font-normal text-soft ${i === 0 ? '' : 'pt-4'}`}>
                    <span className="flex items-center gap-1.5">
                      <LevelChip level={heading} />
                      <LangText lang={lang}>{t('conj.level', { level: heading })}</LangText>
                    </span>
                  </th>
                </tr>
              )}
              <tr className="border-t border-line align-top first:border-t-0" data-form={form}>
                <th scope="row" className="w-[42%] min-w-24 py-2.5 pr-2 font-normal">
                  <FormName form={form} />
                </th>
                <td className="py-2.5">
                  {result ? (
                    <>
                      <FormText w={result} base={word.word} className="text-lg sm:text-xl" />
                      {result.exception && (
                        <sup className="ml-0.5 text-act" aria-hidden="true">
                          ※
                        </sup>
                      )}
                      {result.alt.length > 0 && (
                        <div className="text-sm text-soft">
                          {t('conj.table.also')}{' '}
                          {result.alt.map((a, k) => (
                            <span key={a.word}>
                              {k > 0 && '、'}
                              <FormText w={a} base={word.word} />
                            </span>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <span className="text-soft">—</span>
                  )}
                </td>
                <td className="w-10 py-1.5 text-right">{result && <SpeakButton text={wordFurigana(result.word, result.reading)} recorded={false} />}</td>
              </tr>
            </Fragment>
          ))}
        </tbody>
      </table>
      {exceptions.map((e) => (
        <p key={e} className="mt-2 flex gap-1.5 text-sm leading-relaxed text-ink">
          <span className="text-act" aria-hidden="true">
            ※
          </span>
          <Loc text={conjReference.exceptions[e]} />
        </p>
      ))}
    </div>
  )
}

/** One conjugation item (a word in one form) in a list of mistakes or weak points. */
export function ConjItemRow({ id, vocab }: { id: string; vocab: ReadonlyMap<string, VocabItem> }) {
  const d = describeConjItem(id, vocab)
  if (!d) return null
  return (
    <Link
      to={`/word/${d.item.id}`}
      className="item-row"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-1.5 text-xl">
          <Furi w={d.prompt} />
          <span aria-hidden="true" className="text-soft">
            →
          </span>
          {d.target === GROUP_KEY ? (
            <span className="text-lg font-semibold">
              <GroupName group={d.word.group} />
            </span>
          ) : (
            d.answer && <Furi w={d.answer} className="font-semibold" />
          )}
        </div>
        <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-sm text-soft">
          {d.target !== GROUP_KEY && <FormName form={d.target} />}
          <Loc text={meaningText(d.item)} />
        </div>
      </div>
      <ChevronRight className="shrink-0 text-soft" />
    </Link>
  )
}
