import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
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
import { JaText } from '../components/Ja.tsx'
import { LangText, Loc, Name } from '../components/Loc.tsx'
import { Chip, PageHeader, Part, Segmented, SideScroll, btn } from '../components/ui.tsx'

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
    <Part id={`conj-${id}`} className="scroll-mt-20" title={<LangText lang={lang}>{title}</LangText>}>
      {children}
    </Part>
  )
}

function SubTitle({ children }: { children: string }) {
  const lang = useLang()
  return (
    <h3 className="mb-2 mt-6 font-bold">
      <LangText lang={lang}>{children}</LangText>
    </h3>
  )
}

function Prose({ text, className = '' }: { text: Localized; className?: string }) {
  return <Loc text={text} block className={`measure ${className}`} />
}

function ExceptionNote({ id }: { id: ConjException }) {
  return (
    <p className="measure flex gap-1.5">
      <span className="text-act" aria-hidden="true">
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
        <span key={a.word} className="text-soft">
          ／<Furi w={a} />
        </span>
      ))}
    </span>
  )
}

function GrammarLinks({ ids, grammar, later }: { ids: readonly string[]; grammar: GrammarMap | undefined; later?: string }) {
  const t = useT()
  if (ids.length === 0) {
    return later ? <p className="mt-3 text-sm text-soft">{t('conj.grammar.later', { level: later })}</p> : null
  }
  return (
    <div className="mt-3">
      <p className="entry-label">{t('conj.grammar')}</p>
      <div className="flex flex-wrap gap-x-5">
        {ids.map((id) => {
          const point = grammar?.get(id)
          return point ? (
            <Link
              key={id}
              to={`/grammar/${id}`}
              className="inline-flex min-h-11 items-center text-act underline underline-offset-4"
            >
              <JaText text={point.pattern} />
            </Link>
          ) : null
        })}
      </div>
    </div>
  )
}

function GroupLabel({ group }: { group: ConjGroup }) {
  return (
    <div className="font-semibold">
      <GroupName group={group} />
    </div>
  )
}

/** A verb with its meaning and two telling forms: 帰る — 帰ります・帰って. */
function VerbNote({ w, group, forms, tag }: { w: ConjGlossedWord; group: ConjGroup; forms: readonly ConjForm[]; tag?: ReactNode }) {
  return (
    <div className="border-b border-line py-3">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <Furi w={w} className="text-xl font-semibold" />
        <Loc text={w.meaning} inline className="text-sm text-soft" />
        {tag}
      </div>
      <div className="mt-0.5 flex flex-wrap gap-x-3 text-ink">
        {forms.map((form) => {
          const r = conjugate(w.word, w.reading, group, form)
          return r ? <Furi key={form} w={r} /> : null
        })}
      </div>
    </div>
  )
}

/** One form: a row with its name, what it does and one example; it opens to the rules of the three groups and the rest. */
function FormCard({ form, grammar, open, onOpen }: { form: VerbForm; grammar: GrammarMap | undefined; open: boolean; onOpen: (open: boolean) => void }) {
  const t = useT()
  const f = ref.forms.find((x) => x.form === form)
  if (!f) return null
  const level = VERB_FORM_LEVEL[form]
  const rows: { group: 1 | 2 | 3; rule: Localized; examples: ConjWord[] }[] = [
    { group: 1, rule: f.rules.g1, examples: [f.examples.g1] },
    { group: 2, rule: f.rules.g2, examples: [f.examples.g2] },
    { group: 3, rule: f.rules.g3, examples: [SURU, KURU] },
  ]
  const example = conjugate(f.examples.g1.word, f.examples.g1.reading, 1, form)
  return (
    <details id={`form-${form}`} data-testid={`form-${form}`} open={open} onToggle={(e) => onOpen(e.currentTarget.open)} className="fold form-row scroll-mt-20">
      <summary>
        <div>
          <h3 className="text-xl font-bold">
            <FormName form={form} />
          </h3>
          {example && <Arrow from={drillPrompt({ ...f.examples.g1, group: 1 }, form)} to={example} className="text-lg" />}
        </div>
      </summary>
      <div className="fold-body">
        <p title={t('conj.level', { level })}>
          <LevelChip level={level} />
        </p>
        <Prose text={f.use} />
        <div className="form-rules">
          {rows.map((r) => (
            <div key={r.group}>
              <GroupLabel group={r.group} />
              <Prose text={r.rule} />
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
      </div>
    </details>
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
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ block: 'start' })
  const [opened, setOpened] = useState<ReadonlySet<VerbForm>>(new Set())
  const open = (form: VerbForm, on: boolean) => setOpened((now) => (now.has(form) === on ? now : new Set(on ? [...now, form] : [...now].filter((x) => x !== form))))
  // A link to a form (#/conjugation#form-te) opens it and goes to it; one to another part of the page goes there.
  const { hash, key } = useLocation()
  useEffect(() => {
    const id = decodeURIComponent(hash.slice(1))
    if (!id) return
    const form = VERB_FORMS.find((f) => `form-${f}` === id)
    if (form) {
      setFilter((now) => (now === 'all' || now === VERB_FORM_LEVEL[form] ? now : 'all'))
      open(form, true)
    }
    // After the page is drawn with it open, and after a new page has gone to its top (Layout.tsx).
    const timer = setTimeout(() => jump(id))
    return () => clearTimeout(timer)
  }, [hash, key])

  return (
    <article data-testid="conjugation-page">
      <PageHeader title={t('conj.title')} back="/learn" />
      <Prose text={ref.intro} className="-mt-2" />
      <div className="actions !mt-4">
        <Link to="/conjugation/drill" className={btn('primary')} data-testid="drill-link">
          {t('conj.drill')}
        </Link>
      </div>

      <nav aria-label={t('conj.toc')} className="mt-4 flex flex-wrap gap-x-5">
        {SECTION_IDS.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => jump(`conj-${id}`)}
            className="min-h-11 text-act hover:underline"
          >
            <LangText lang={lang}>{t(`conj.toc.${id}` as Key)}</LangText>
          </button>
        ))}
      </nav>

      <Section id="groups" title={t('conj.groups.title')}>
        <div className="lg:grid lg:grid-cols-3 lg:gap-x-12">
          {ref.groups.map((g) => (
            <div key={g.group} className="border-b border-line py-4 first:pt-0 lg:border-b-0 lg:pt-0">
              <h3 className="font-semibold">
                <Name text={g.name} />{' '}
                <span lang="ja" className="font-normal text-soft">
                  {g.ja}
                </span>
              </h3>
              <Prose text={g.about} />
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-lg">
                {g.examples.map((e) => (
                  <Furi key={e.word} w={e} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section id="identify" title={t('conj.identify.title')}>
        <ol className="grid list-decimal gap-2 pl-5">
          {[ref.identify.group3, ref.identify.notRu, ref.identify.otherRu, ref.identify.ieRu].map((step) => (
            <li key={step.en}>
              <Prose text={step} />
            </li>
          ))}
        </ol>
        <SubTitle>{t('conj.identify.masu')}</SubTitle>
        <Prose text={ref.identify.fromMasu} />

        <SubTitle>{t('conj.lookalikes.title')}</SubTitle>
        <Prose text={ref.lookalikes.intro} className="mb-2" />
        <div className="border-t border-line sm:grid sm:grid-cols-2 sm:gap-x-12" data-testid="lookalikes">
          {ref.lookalikes.verbs.map((v) => (
            <VerbNote key={v.word} w={v} group={1} forms={['masu', 'te']} />
          ))}
        </div>

        <SubTitle>{t('conj.pairs.title')}</SubTitle>
        <div className="border-t border-line">
          {ref.lookalikes.pairs.map((p) => (
            <div key={p.g1.word} className="sm:grid sm:grid-cols-2 sm:gap-x-12">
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
        <div>
          {forms.map((form) => (
            <FormCard key={form} form={form} grammar={grammar} open={opened.has(form)} onOpen={(on) => open(form, on)} />
          ))}
        </div>
      </Section>

      <Section id="teTa" title={t('conj.teTa.title')}>
          <Prose text={ref.teTa.intro} />
          <div className="mt-2 divide-y divide-line lg:grid lg:grid-cols-2 lg:gap-x-12" data-testid="te-ta">
            {ref.teTa.rows.map((row) => (
              <div key={row.te} className="py-3">
                <div lang="ja" className="flex flex-wrap items-baseline gap-x-2 font-ja text-xl">
                  <span className="font-semibold">{row.endings.join('・')}</span>
                  <span aria-hidden="true" className="text-soft">
                    →
                  </span>
                  <span className="font-bold text-act">{row.te}</span>
                  <span className="text-soft">／</span>
                  <span className="font-bold text-act">{row.ta}</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-lg">
                  {row.examples.map((e) => (
                    <FormArrow key={e.word} w={e} group={1} form="te" />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="grid gap-1.5 border-t border-line pt-3">
            <ExceptionNote id="iku" />
            <ExceptionNote id="tou" />
          </div>
      </Section>

      <Section id="irregular" title={t('conj.irregular.title')}>
        <Prose text={ref.irregular.intro} className="mb-2" />
        <ul className="grid gap-2">
          {[ref.irregular.suru, ref.irregular.kuru, ref.irregular.aru].map((note) => (
            <li key={note.en}>
              <Prose text={note} />
            </li>
          ))}
        </ul>

        <SubTitle>{t('conj.irregular.forms')}</SubTitle>
        <SideScroll label={t('conj.irregular.forms')}>
          <table className="w-full max-w-3xl border-collapse text-left" data-testid="irregular-table">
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
                <tr key={form} className="border-t border-line align-top">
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
        </SideScroll>

        <SubTitle>{t('conj.honorific.title')}</SubTitle>
        <Prose text={ref.honorific.intro} className="mb-2" />
        <div className="border-t border-line sm:grid sm:grid-cols-2 sm:gap-x-12">
          {ref.honorific.verbs.map((v) => (
            <VerbNote key={v.word} w={v} group={1} forms={['masu', 'imperative']} />
          ))}
        </div>
      </Section>

      <Section id="adjectives" title={t('conj.adjectives.title')}>
        <Prose text={ref.adjectives.intro} className="mb-2" />
        <div className="sm:grid sm:grid-cols-2 sm:gap-x-12">
          {(['i', 'na'] as const).map((type) => {
            const info = ref.adjectives.types[type]
            return (
              <div key={type} className="pb-3">
                <h3 className="font-semibold">
                  <Name text={info.name} />{' '}
                  <span lang="ja" className="font-normal text-soft">
                    {info.ja}
                  </span>
                </h3>
                <Prose text={info.about} />
              </div>
            )
          })}
        </div>
        <div>
          {ADJ_FORMS.map((form) => {
            const f = ref.adjectives.forms.find((x) => x.form === form)
            if (!f) return null
            return (
              <div key={form} data-testid={`adj-form-${form}`} className="border-t border-line py-5">
                <h3 className="text-xl font-bold">
                  <FormName form={form} />
                </h3>
                <div className="form-rules is-two">
                  {(['i', 'na'] as const).map((type) => (
                    <div key={type}>
                      <GroupLabel group={type} />
                      <Prose text={f.rules[type]} />
                      <div className="mt-1 text-lg">
                        <FormArrow w={ref.adjectives.types[type].example} group={type} form={form} />
                      </div>
                    </div>
                  ))}
                </div>
                <GrammarLinks ids={f.grammar} grammar={grammar} />
              </div>
            )
          })}
        </div>

        <SubTitle>{t('conj.noun.title')}</SubTitle>
        <div data-testid="noun-table" className="max-w-3xl">
          <p className="mb-2">
            <LangText lang={lang}>{t('conj.noun.about')}</LangText>
          </p>
          <ConjTable word={NOUN} levels={false} />
          <p className="mt-2">
            <LangText lang={lang}>{t('conj.noun.polite')}</LangText>
          </p>
        </div>

        <SubTitle>{t('conj.adjectives.ii')}</SubTitle>
        <div className="max-w-3xl">
          <ConjTable word={II} levels={false} />
        </div>

        <ul className="mt-4 grid list-disc gap-2 pl-5">
          {ref.adjectives.notes.map((note) => (
            <li key={note.en}>
              <Prose text={note} />
            </li>
          ))}
        </ul>
      </Section>

      <div className="actions">
        <Link to="/conjugation/drill" className={btn('secondary')}>
          {t('conj.drill')}
        </Link>
      </div>
    </article>
  )
}

/** Small "Group 1" / "Group 2" tag next to a verb. */
function LevelTag({ group }: { group: ConjGroup }) {
  return (
    <Chip className="bg-wash text-act">
      <GroupName group={group} />
    </Chip>
  )
}
