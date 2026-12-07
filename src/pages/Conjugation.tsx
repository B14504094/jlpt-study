import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { conjReference as ref } from '../data/conjugation.ts'
import { loadGrammarIndex, useLoad, type GrammarIndex } from '../data/index.ts'
import type { ConjGlossedWord, ConjWord, Localized } from '../data/schema.ts'
import { useLang, useT, type Key } from '../i18n/index.ts'
import {
  ADJ_FORMS,
  VERB_FORMS,
  VERB_FORM_LEVEL,
  conjugate,
  type ConjException,
  type ConjForm,
  type ConjGroup,
  type VerbForm,
  type Written,
} from '../lib/conjugate.ts'
import { drillPrompt } from '../lib/conjDrill.ts'
import type { Conjugable } from '../lib/wordClass.ts'
import { Arrow, ConjTable, FormName, Furi, GroupName, LevelChip } from '../components/conj.tsx'
import { LangText, Loc } from '../components/Loc.tsx'
import { Card, Chip, PageHeader, Segmented, btn } from '../components/ui.tsx'
import { SectionTitle } from './common.tsx'

type GrammarMap = GrammarIndex

const SURU: ConjWord = { word: 'する', reading: 'する' }
const KURU: ConjWord = { word: '来る', reading: 'くる' }
const II: Conjugable = { word: 'いい', reading: 'いい', group: 'i' }
const NOUN: Conjugable = { word: '学生', reading: 'がくせい', group: 'noun' }

/** One verb for each irregularity, so a form's card can show the exceptions that apply to it. */
const EXCEPTION_VERBS: { key: ConjException; verb: Conjugable }[] = [
  { key: 'iku', verb: { word: '行く', reading: 'いく', group: 1 } },
  { key: 'tou', verb: { word: '問う', reading: 'とう', group: 1 } },
  { key: 'aru', verb: { word: 'ある', reading: 'ある', group: 1 } },
  { key: 'honorific', verb: { word: 'いらっしゃる', reading: 'いらっしゃる', group: 1 } },
  { key: 'kureru', verb: { word: 'くれる', reading: 'くれる', group: 2 } },
  { key: 'kanjiSuru', verb: { word: '愛する', reading: 'あいする', group: 3 } },
  { key: 'zuru', verb: { word: '応ずる', reading: 'おうずる', group: 3 } },
]

function exceptionsFor(form: ConjForm): ConjException[] {
  return EXCEPTION_VERBS.filter(({ key, verb }) => conjugate(verb.word, verb.reading, verb.group, form)?.exception === key).map((e) => e.key)
}

const SECTION_IDS = ['groups', 'identify', 'forms', 'teTa', 'irregular', 'adjectives'] as const

function Section({ id, title, children }: { id: (typeof SECTION_IDS)[number]; title: string; children: ReactNode }) {
  const lang = useLang()
  return (
    <section id={`conj-${id}`} className="scroll-mt-20">
      <SectionTitle>
        <LangText lang={lang}>{title}</LangText>
      </SectionTitle>
      {children}
    </section>
  )
}

function SubTitle({ children }: { children: string }) {
  const lang = useLang()
  return (
    <h3 className="mb-2 mt-5 font-semibold">
      <LangText lang={lang}>{children}</LangText>
    </h3>
  )
}

function Prose({ text, className = '' }: { text: Localized; className?: string }) {
  return <Loc text={text} block className={`leading-relaxed ${className}`} />
}

function ExceptionNote({ id }: { id: ConjException }) {
  return (
    <p className="flex gap-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
      <span className="text-amber-600 dark:text-amber-400" aria-hidden="true">
        ※
      </span>
      <Loc text={ref.exceptions[id]} />
    </p>
  )
}

/** `書く → 書いて`, made by the conjugation engine (the ます-form is the starting point for the dictionary form). */
function FormArrow({ w, group, form }: { w: Written; group: ConjGroup; form: ConjForm }) {
  const result = conjugate(w.word, w.reading, group, form)
  if (!result) return null
  const from = drillPrompt({ ...w, group }, form)
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
      {from.word === result.word ? <Furi w={result} className="font-semibold" /> : <Arrow from={from} to={result} />}
      {result.alt.map((a) => (
        <span key={a.word} className="text-slate-600 dark:text-slate-400">
          ／<Furi w={a} />
        </span>
      ))}
    </span>
  )
}

function GrammarLinks({ ids, grammar, later }: { ids: readonly string[]; grammar: GrammarMap | undefined; later?: string }) {
  const t = useT()
  if (ids.length === 0) {
    return later ? <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">{t('conj.grammar.later', { level: later })}</p> : null
  }
  return (
    <div className="mt-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">{t('conj.grammar')}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {ids.map((id) => {
          const point = grammar?.get(id)
          return point ? (
            <Link
              key={id}
              to={`/grammar/${id}`}
              lang="ja"
              className="inline-flex min-h-11 items-center rounded-full border border-indigo-200 bg-indigo-50 px-3 text-sm font-medium text-indigo-700 hover:border-indigo-400 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"
            >
              {point.pattern}
            </Link>
          ) : null
        })}
      </div>
    </div>
  )
}

function GroupLabel({ group }: { group: ConjGroup }) {
  return (
    <div className="text-xs font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
      <GroupName group={group} />
    </div>
  )
}

/** A verb with its meaning and two telling forms: 帰る — 帰ります・帰って. */
function VerbNote({ w, group, forms, tag }: { w: ConjGlossedWord; group: ConjGroup; forms: readonly ConjForm[]; tag?: ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <Furi w={w} className="text-xl font-semibold" />
        <Loc text={w.meaning} inline className="text-sm text-slate-600 dark:text-slate-300" />
        {tag}
      </div>
      <div className="mt-0.5 flex flex-wrap gap-x-3 text-slate-700 dark:text-slate-200">
        {forms.map((form) => {
          const r = conjugate(w.word, w.reading, group, form)
          return r ? <Furi key={form} w={r} /> : null
        })}
      </div>
    </div>
  )
}

function FormCard({ form, grammar }: { form: VerbForm; grammar: GrammarMap | undefined }) {
  const t = useT()
  const f = ref.forms.find((x) => x.form === form)
  if (!f) return null
  const level = VERB_FORM_LEVEL[form]
  const rows: { group: 1 | 2 | 3; rule: Localized; examples: ConjWord[] }[] = [
    { group: 1, rule: f.rules.g1, examples: [f.examples.g1] },
    { group: 2, rule: f.rules.g2, examples: [f.examples.g2] },
    { group: 3, rule: f.rules.g3, examples: [SURU, KURU] },
  ]
  return (
    <div id={`form-${form}`} data-testid={`form-${form}`} className="scroll-mt-20">
      <Card>
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-xl">
            <FormName form={form} />
          </h3>
          <span title={t('conj.level', { level })}>
            <LevelChip level={level} />
          </span>
        </div>
        <Prose text={f.use} className="mt-1 text-sm text-slate-700 dark:text-slate-200" />
        <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map((r) => (
            <div key={r.group} className="py-2.5">
              <GroupLabel group={r.group} />
              <Prose text={r.rule} className="text-sm" />
              <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-lg">
                {r.examples.map((e) => (
                  <FormArrow key={e.word} w={e} group={r.group} form={form} />
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="grid gap-1.5">
          {exceptionsFor(form).map((e) => (
            <ExceptionNote key={e} id={e} />
          ))}
        </div>
        <GrammarLinks ids={f.grammar} grammar={grammar} later={level} />
      </Card>
    </div>
  )
}

type LevelFilter = 'all' | 'N5' | 'N4'

export function ConjugationPage() {
  const t = useT()
  const lang = useLang()
  // The links need only the patterns: the level outlines, not every level's data.
  const index = useLoad('grammar-index', loadGrammarIndex)
  const grammar = index.status === 'ready' ? index.data : undefined
  const [filter, setFilter] = useState<LevelFilter>('all')
  const forms = VERB_FORMS.filter((f) => filter === 'all' || VERB_FORM_LEVEL[f] === filter)
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <article data-testid="conjugation-page">
      <PageHeader title={t('conj.title')} back="/learn" />
      <Prose text={ref.intro} className="-mt-2" />
      <Link to="/conjugation/drill" className={btn('primary', 'mt-4 w-full')} data-testid="drill-link">
        {t('conj.drill')}
      </Link>

      <nav aria-label={t('conj.toc')} className="mt-4 flex flex-wrap gap-1.5">
        {SECTION_IDS.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => jump(`conj-${id}`)}
            className="min-h-11 rounded-full border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:border-indigo-400 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
          >
            <LangText lang={lang}>{t(`conj.toc.${id}` as Key)}</LangText>
          </button>
        ))}
      </nav>

      <Section id="groups" title={t('conj.groups.title')}>
        <div className="grid gap-2.5">
          {ref.groups.map((g) => (
            <Card key={g.group}>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold">
                  <Loc text={g.name} />
                </h3>
                <Chip>
                  <span lang="ja">{g.ja}</span>
                </Chip>
              </div>
              <Prose text={g.about} className="mt-1 text-sm text-slate-700 dark:text-slate-200" />
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-lg">
                {g.examples.map((e) => (
                  <Furi key={e.word} w={e} />
                ))}
              </div>
            </Card>
          ))}
        </div>
      </Section>

      <Section id="identify" title={t('conj.identify.title')}>
        <Card>
          <ol className="grid list-decimal gap-2.5 pl-5">
            {[ref.identify.group3, ref.identify.notRu, ref.identify.otherRu, ref.identify.ieRu].map((step) => (
              <li key={step.en}>
                <Prose text={step} className="text-sm" />
              </li>
            ))}
          </ol>
          <div className="mt-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              <LangText lang={lang}>{t('conj.identify.masu')}</LangText>
            </p>
            <Prose text={ref.identify.fromMasu} className="mt-1 text-sm" />
          </div>
        </Card>

        <SubTitle>{t('conj.lookalikes.title')}</SubTitle>
        <Prose text={ref.lookalikes.intro} className="mb-2.5 text-sm text-slate-700 dark:text-slate-200" />
        <div className="grid gap-2 sm:grid-cols-2" data-testid="lookalikes">
          {ref.lookalikes.verbs.map((v) => (
            <VerbNote key={v.word} w={v} group={1} forms={['masu', 'te']} />
          ))}
        </div>

        <SubTitle>{t('conj.pairs.title')}</SubTitle>
        <div className="grid gap-2.5">
          {ref.lookalikes.pairs.map((p) => (
            <div key={p.g1.word} className="grid gap-2 sm:grid-cols-2">
              <VerbNote w={p.g1} group={1} forms={['masu', 'te', 'nai']} tag={<LevelTag group={1} />} />
              <VerbNote w={p.g2} group={2} forms={['masu', 'te', 'nai']} tag={<LevelTag group={2} />} />
            </div>
          ))}
        </div>
      </Section>

      <Section id="forms" title={t('conj.forms.title')}>
        <div className="mb-3">
          <Segmented<LevelFilter>
            label={t('conj.forms.filter')}
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: t('conj.forms.all') },
              { value: 'N5', label: 'N5' },
              { value: 'N4', label: 'N4' },
            ]}
          />
        </div>
        <div className="grid gap-2.5">
          {forms.map((form) => (
            <FormCard key={form} form={form} grammar={grammar} />
          ))}
        </div>
      </Section>

      <Section id="teTa" title={t('conj.teTa.title')}>
        <Card>
          <Prose text={ref.teTa.intro} className="text-sm text-slate-700 dark:text-slate-200" />
          <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800" data-testid="te-ta">
            {ref.teTa.rows.map((row) => (
              <div key={row.te} className="py-3">
                <div lang="ja" className="flex flex-wrap items-baseline gap-x-2 font-ja text-xl">
                  <span className="font-semibold">{row.endings.join('・')}</span>
                  <span aria-hidden="true" className="text-slate-400">
                    →
                  </span>
                  <span className="font-bold text-indigo-600 dark:text-indigo-400">{row.te}</span>
                  <span className="text-slate-400">／</span>
                  <span className="font-bold text-indigo-600 dark:text-indigo-400">{row.ta}</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-lg">
                  {row.examples.map((e) => (
                    <FormArrow key={e.word} w={e} group={1} form="te" />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="grid gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
            <ExceptionNote id="iku" />
            <ExceptionNote id="tou" />
          </div>
        </Card>
      </Section>

      <Section id="irregular" title={t('conj.irregular.title')}>
        <Prose text={ref.irregular.intro} className="mb-2.5 text-sm text-slate-700 dark:text-slate-200" />
        <Card>
          <ul className="grid gap-2.5">
            {[ref.irregular.suru, ref.irregular.kuru, ref.irregular.aru].map((note) => (
              <li key={note.en}>
                <Prose text={note} className="text-sm" />
              </li>
            ))}
          </ul>
        </Card>

        <SubTitle>{t('conj.irregular.forms')}</SubTitle>
        <Card>
          <table className="w-full border-collapse text-left" data-testid="irregular-table">
            <thead>
              <tr className="text-lg">
                <th scope="col">
                  <span className="sr-only">{t('conj.table.title')}</span>
                </th>
                <th scope="col" className="pb-1 font-semibold">
                  <Furi w={SURU} />
                </th>
                <th scope="col" className="pb-1 font-semibold">
                  <Furi w={KURU} />
                </th>
              </tr>
            </thead>
            <tbody>
              {VERB_FORMS.map((form) => (
                <tr key={form} className="border-t border-slate-100 align-top dark:border-slate-800">
                  <th scope="row" className="w-[7.5rem] py-2 pr-2 text-sm font-normal sm:w-[38%]">
                    <FormName form={form} />
                  </th>
                  {[SURU, KURU].map((w) => {
                    const r = conjugate(w.word, w.reading, 3, form)
                    return (
                      <td key={w.word} className="whitespace-nowrap py-2 pr-1 text-lg">
                        {r ? <Furi w={r} /> : '—'}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <SubTitle>{t('conj.honorific.title')}</SubTitle>
        <Prose text={ref.honorific.intro} className="mb-2.5 text-sm text-slate-700 dark:text-slate-200" />
        <div className="grid gap-2 sm:grid-cols-2">
          {ref.honorific.verbs.map((v) => (
            <VerbNote key={v.word} w={v} group={1} forms={['masu', 'imperative']} />
          ))}
        </div>
      </Section>

      <Section id="adjectives" title={t('conj.adjectives.title')}>
        <Prose text={ref.adjectives.intro} className="mb-2.5 text-sm text-slate-700 dark:text-slate-200" />
        <div className="grid gap-2.5 sm:grid-cols-2">
          {(['i', 'na'] as const).map((type) => {
            const info = ref.adjectives.types[type]
            return (
              <Card key={type}>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">
                    <Loc text={info.name} />
                  </h3>
                  <Chip>
                    <span lang="ja">{info.ja}</span>
                  </Chip>
                </div>
                <Prose text={info.about} className="mt-1 text-sm text-slate-700 dark:text-slate-200" />
              </Card>
            )
          })}
        </div>
        <div className="mt-2.5 grid gap-2.5">
          {ADJ_FORMS.map((form) => {
            const f = ref.adjectives.forms.find((x) => x.form === form)
            if (!f) return null
            return (
              <div key={form} data-testid={`adj-form-${form}`}>
                <Card>
                  <h3 className="text-xl">
                    <FormName form={form} />
                  </h3>
                  <div className="mt-1 divide-y divide-slate-100 dark:divide-slate-800">
                    {(['i', 'na'] as const).map((type) => (
                      <div key={type} className="py-2.5">
                        <GroupLabel group={type} />
                        <Prose text={f.rules[type]} className="text-sm" />
                        <div className="mt-1 text-lg">
                          <FormArrow w={ref.adjectives.types[type].example} group={type} form={form} />
                        </div>
                      </div>
                    ))}
                  </div>
                  <GrammarLinks ids={f.grammar} grammar={grammar} />
                </Card>
              </div>
            )
          })}
        </div>

        <SubTitle>{t('conj.noun.title')}</SubTitle>
        <Card data-testid="noun-table">
          <p className="mb-2 text-sm text-slate-700 dark:text-slate-200">
            <LangText lang={lang}>{t('conj.noun.about')}</LangText>
          </p>
          <ConjTable word={NOUN} levels={false} />
          <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">
            <LangText lang={lang}>{t('conj.noun.polite')}</LangText>
          </p>
        </Card>

        <SubTitle>{t('conj.adjectives.ii')}</SubTitle>
        <Card>
          <ConjTable word={II} levels={false} />
        </Card>

        <Card className="mt-2.5">
          <ul className="grid list-disc gap-2 pl-5">
            {ref.adjectives.notes.map((note) => (
              <li key={note.en}>
                <Prose text={note} className="text-sm" />
              </li>
            ))}
          </ul>
        </Card>
      </Section>

      <Link to="/conjugation/drill" className={btn('primary', 'mt-6 w-full')}>
        {t('conj.drill')}
      </Link>
    </article>
  )
}

/** Small "Group 1" / "Group 2" tag next to a verb. */
function LevelTag({ group }: { group: ConjGroup }) {
  return (
    <Chip className="bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
      <GroupName group={group} />
    </Chip>
  )
}
