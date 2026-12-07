import { useEffect } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { loadGuide, useLoad } from '../data/index.ts'
import { parseLevelParam } from '../data/index.ts'
import { LEVELS, type Guide, type Level } from '../data/schema.ts'
import { useLang, useT, type Key } from '../i18n/index.ts'
import { ITEM_SKILL } from '../lib/mock.ts'
import { doneKey } from '../lib/path.ts'
import { useProgress } from '../store/progress.ts'
import { Ja } from '../components/Ja.tsx'
import { Loc } from '../components/Loc.tsx'
import { Card, PageHeader, Segmented, btn } from '../components/ui.tsx'
import { Loaded, NotFound, SectionTitle } from './common.tsx'

export function GuidePage() {
  const level = parseLevelParam(useParams().level)
  const state = useLoad('guide', loadGuide)
  if (!level) return <NotFound />
  return <Loaded state={state}>{(guide) => <GuideBody key={level} guide={guide} level={level} />}</Loaded>
}

const th = 'border-b border-slate-200 px-2 py-2 text-left font-semibold sm:px-3 dark:border-slate-700'
const td = 'border-b border-slate-100 px-2 py-2 sm:px-3 dark:border-slate-800'
// Numbers and their units stay together: "105 分鐘" never breaks after the number.
const num = 'whitespace-nowrap text-right tabular-nums'

function GuideBody({ guide, level }: { guide: Guide; level: Level }) {
  const t = useT()
  const lang = useLang()
  const navigate = useNavigate()
  const markDone = useProgress((s) => s.markDone)
  useEffect(() => markDone(doneKey.guide(level)), [level, markDone])
  const info = guide.levels.find((l) => l.level === level)!
  const types = guide.itemTypes.filter((it) => it.levels.includes(level))
  const totalMinutes = info.sections.reduce((n, s) => n + s.minutes, 0)
  const skills = ['vocab', 'grammar', 'reading', 'listening'] as const

  return (
    <div data-testid="guide">
      <PageHeader title={t('guide.title', { level })} back="/learn" />
      <div className="mb-4">
        <Segmented<Level> label={t('guide.level')} value={level} onChange={(l) => navigate(`/guide/${l}`, { replace: true })} options={LEVELS.map((l) => ({ value: l, label: l }))} />
      </div>

      <Card>
        <h2 className="font-semibold">{t('guide.sections')}</h2>
        <table className="mt-2 w-full text-sm" data-testid="guide-sections">
          <thead>
            <tr>
              <th className={th}>{t('guide.section')}</th>
              <th className={`${th} whitespace-nowrap text-right`}>{t('guide.minutes')}</th>
            </tr>
          </thead>
          <tbody>
            {info.sections.map((s) => (
              <tr key={s.id}>
                <td className={td}>{t(`testSection.${s.id}` as Key)}</td>
                <td className={`${td} ${num}`}>{t('guide.min', { n: s.minutes })}</td>
              </tr>
            ))}
            <tr>
              <td className={`${td} font-semibold`}>{t('guide.total')}</td>
              <td className={`${td} ${num} font-semibold`}>{t('guide.min', { n: totalMinutes })}</td>
            </tr>
          </tbody>
        </table>
        {(level === 'N3' || level === 'N4' || level === 'N5') && <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">{t(level === 'N3' ? 'guide.sectionsNote.n3' : 'guide.sectionsNote')}</p>}
      </Card>

      <Card className="mt-3">
        <h2 className="font-semibold">{t('guide.scoring')}</h2>
        <table className="mt-2 w-full text-sm" data-testid="guide-scoring">
          <thead>
            <tr>
              <th className={th}>{t('guide.scoringSection')}</th>
              <th className={`${th} whitespace-nowrap text-right`}>{t('guide.range')}</th>
              {/* May wrap: "Sectional pass mark" on one line made the table 2 px wider than a 320 px screen. */}
              <th className={`${th} text-right`}>{t('guide.passMark')}</th>
            </tr>
          </thead>
          <tbody>
            {info.scoring.map((s) => (
              <tr key={s.id}>
                <td className={td}>{t(`scoringSection.${s.id}` as Key)}</td>
                <td className={`${td} ${num}`}>0–{s.max}</td>
                <td className={`${td} ${num}`}>{s.pass}</td>
              </tr>
            ))}
            <tr>
              <td className={`${td} font-semibold`}>{t('guide.overall')}</td>
              <td className={`${td} ${num} font-semibold`}>0–{info.total.max}</td>
              <td className={`${td} ${num} font-semibold`}>{info.total.pass}</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">{t('guide.scoringNote')}</p>
      </Card>

      <SectionTitle>{t('guide.tips')}</SectionTitle>
      <div className="grid gap-2">
        {guide.general.map((g, i) => (
          <Card key={i}>
            <Loc text={g.title} block className="font-semibold" />
            <Loc text={g.body} block className="mt-1 text-sm leading-relaxed" />
          </Card>
        ))}
      </div>

      <SectionTitle>{t('guide.itemTypes', { level })}</SectionTitle>
      {skills.map((skill) => {
        const list = types.filter((it) => ITEM_SKILL[it.id] === skill)
        if (list.length === 0) return null
        return (
          <div key={skill} className="mb-4">
            <h3 className="mb-2 font-semibold text-slate-700 dark:text-slate-200">{t(`skill.${skill}` as Key)}</h3>
            <div className="grid gap-2">
              {list.map((it) => (
                <details key={it.id} className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" data-testid={`item-${it.id}`}>
                  <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-2 px-4 py-3">
                    <span className="min-w-0">
                      <span className="font-semibold">
                        <Loc text={it.name} />
                      </span>{' '}
                      <Ja text={it.ja} className="text-slate-600 dark:text-slate-400" />
                    </span>
                    {/* The count moves to the next line as one piece, never split inside. */}
                    {info.mock[it.id] && <span className="shrink-0 whitespace-nowrap text-xs text-slate-600 dark:text-slate-400">{t('guide.inMock', { n: info.mock[it.id]! })}</span>}
                  </summary>
                  <div className="px-4 pb-4 text-sm">
                    <Loc text={it.what} block className="leading-relaxed" />
                    {it.length?.[level] && <p className="mt-1 text-slate-600 dark:text-slate-400">{t('guide.length', { len: it.length[level]! })}</p>}
                    <p className="mt-3 font-semibold">{t('guide.strategy')}</p>
                    <ul className="mt-1 list-disc space-y-1 pl-5">
                      {it.strategy.map((s, i) => (
                        <li key={i}>
                          <Loc text={s} className="leading-relaxed" />
                        </li>
                      ))}
                    </ul>
                  </div>
                </details>
              ))}
            </div>
          </div>
        )
      })}

      <Card className="mt-4">
        <h2 className="font-semibold">{t('mock.title', { level })}</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t('guide.mockAbout')}</p>
        <Link to={`/mock/${level}`} className={btn('primary', 'mt-3')}>
          {t('mock.open')}
        </Link>
      </Card>

      <Card className="mt-3" >
        <h2 className="font-semibold">{t('guide.source')}</h2>
        <Loc text={guide.source.note} block className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300" />
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">{t('guide.retrieved', { date: guide.source.retrieved })}</p>
        <ul className="mt-2 grid gap-1.5 text-sm" data-testid="guide-sources">
          {guide.source.pages.map((p) => (
            <li key={p.url}>
              <a href={p.url} target="_blank" rel="noopener noreferrer" className="font-medium text-indigo-600 hover:underline dark:text-indigo-400" lang="en">
                {p.title}
              </a>
              {lang === 'zh-Hant' && <span className="text-slate-600 dark:text-slate-400">{t('guide.english')}</span>}
              {p.snapshot && (
                <>
                  {' · '}
                  <a href={p.snapshot} target="_blank" rel="noopener noreferrer" className="text-slate-600 hover:underline dark:text-slate-400">
                    {t('guide.archive')}
                  </a>
                </>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
