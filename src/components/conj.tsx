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
      <span aria-hidden="true" className="text-slate-400">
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
      <span lang="ja" className="font-ja font-semibold">
        {FORM_JA[form]}
      </span>
      {gloss && (
        <LangText lang={lang} className="text-[0.8em] font-normal text-slate-600 dark:text-slate-400">
          {t(`conj.form.${form}` as Key)}
        </LangText>
      )}
    </span>
  )
}

export function LevelChip({ level }: { level: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${
        level === 'N5'
          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
          : 'bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200'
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
                  <th colSpan={3} scope="colgroup" className={`pb-1.5 text-xs font-normal text-slate-600 dark:text-slate-400 ${i === 0 ? '' : 'pt-4'}`}>
                    <span className="flex items-center gap-1.5">
                      <LevelChip level={heading} />
                      <LangText lang={lang}>{t('conj.level', { level: heading })}</LangText>
                    </span>
                  </th>
                </tr>
              )}
              <tr className="border-t border-slate-100 align-top first:border-t-0 dark:border-slate-800" data-form={form}>
                <th scope="row" className="w-[42%] py-2.5 pr-2 font-normal">
                  <FormName form={form} />
                </th>
                <td className="py-2.5">
                  {result ? (
                    <>
                      <Furi w={result} className="text-xl" />
                      {result.exception && (
                        <sup className="ml-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true">
                          ※
                        </sup>
                      )}
                      {result.alt.length > 0 && (
                        <div className="text-sm text-slate-600 dark:text-slate-400">
                          {t('conj.table.also')}{' '}
                          {result.alt.map((a, k) => (
                            <span key={a.word}>
                              {k > 0 && '、'}
                              <Furi w={a} />
                            </span>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td className="w-10 py-1.5 text-right">{result && <SpeakButton text={result.reading} />}</td>
              </tr>
            </Fragment>
          ))}
        </tbody>
      </table>
      {exceptions.map((e) => (
        <p key={e} className="mt-2 flex gap-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
          <span className="text-amber-600 dark:text-amber-400" aria-hidden="true">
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
      className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-1.5 text-xl">
          <Furi w={d.prompt} />
          <span aria-hidden="true" className="text-slate-400">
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
        <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-sm text-slate-600 dark:text-slate-300">
          {d.target !== GROUP_KEY && <FormName form={d.target} />}
          <Loc text={meaningText(d.item)} />
        </div>
      </div>
      <ChevronRight className="shrink-0 text-slate-400" />
    </Link>
  )
}
