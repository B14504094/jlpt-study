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
import { Loc, Name } from '../components/Loc.tsx'
import { Fold, PageHeader, Part, Segmented, SideScroll, btn } from '../components/ui.tsx'
import { Loaded, NotFound } from './common.tsx'
import { StepNav } from './StepNav.tsx'

export function GuidePage() {
  const level = parseLevelParam(useParams().level)
  const state = useLoad('guide', loadGuide)
  if (!level) return <NotFound />
  return <Loaded state={state}>{(guide) => <GuideBody key={level} guide={guide} level={level} />}</Loaded>
}

const th = 'border-b border-line px-2 py-2 text-left font-semibold sm:px-3'
const td = 'border-b border-line px-2 py-2 sm:px-3'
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

      <Part title={t('guide.sections')}>
        <SideScroll label={t('guide.sections')}>
          <table className="w-full max-w-2xl" data-testid="guide-sections">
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
        </SideScroll>
        {(level === 'N3' || level === 'N4' || level === 'N5') && <p className="measure mt-2 text-soft">{t(level === 'N3' ? 'guide.sectionsNote.n3' : 'guide.sectionsNote')}</p>}
      </Part>

      <Part title={t('guide.scoring')}>
        <SideScroll label={t('guide.scoring')}>
          <table className="w-full max-w-2xl" data-testid="guide-scoring">
            <thead>
              <tr>
                <th className={th}>{t('guide.scoringSection')}</th>
                <th className={`${th} whitespace-nowrap text-right`}>{t('guide.range')}</th>
                {/* May wrap: "Sectional pass mark" on one line made the table 2 px wider than a 320 px screen; 5em keeps 基準分數 clear at 150%. */}
                <th className={`${th} min-w-[5em] text-right`}>{t('guide.passMark')}</th>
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
        </SideScroll>
        <p className="measure mt-2 text-soft">{t('guide.scoringNote')}</p>
      </Part>

      <Part title={t('guide.tips')}>
        <ul className="grid gap-4 lg:grid-cols-2 lg:gap-x-12">
          {guide.general.map((g, i) => (
            <li key={i}>
              <Name text={g.title} block className="font-semibold" />
              <Loc text={g.body} block className="measure" />
            </li>
          ))}
        </ul>
      </Part>

      <Part title={t('guide.itemTypes', { level })}>
        {skills.map((skill) => {
          const list = types.filter((it) => ITEM_SKILL[it.id] === skill)
          if (list.length === 0) return null
          return (
            <div key={skill}>
              <h3 className="field-label mt-4">{t(`skill.${skill}` as Key)}</h3>
              <div className="border-b border-line">
                {list.map((it) => (
                  <Fold
                    key={it.id}
                    testid={`item-${it.id}`}
                    title={
                      <>
                        <Name text={it.name} /> <Ja text={it.ja} narrow className="font-normal text-soft" />
                      </>
                    }
                    note={info.mock[it.id] && t('guide.inMock', { n: info.mock[it.id]! })}
                  >
                    <Loc text={it.what} block className="measure" />
                    {it.length?.[level] && <p className="mt-1 text-soft">{t('guide.length', { len: it.length[level]! })}</p>}
                    <h4 className="mt-3 font-semibold">{t('guide.strategy')}</h4>
                    <ul className="measure mt-1 list-disc space-y-1 pl-5">
                      {it.strategy.map((x, i) => (
                        <li key={i}>
                          <Loc text={x} />
                        </li>
                      ))}
                    </ul>
                  </Fold>
                ))}
              </div>
            </div>
          )
        })}
      </Part>

      <Part title={t('mock.title', { level })}>
        <p className="measure text-soft">{t('guide.mockAbout')}</p>
        <Link to={`/mock/${level}`} className={btn('primary', 'mt-3')}>
          {t('mock.open')}
        </Link>
      </Part>

      <Part title={t('guide.source')}>
        <Loc text={guide.source.note} block className="measure text-soft" />
        <p className="measure mt-2 text-soft">{t('guide.retrieved', { date: guide.source.retrieved })}</p>
        <ul className="mt-2" data-testid="guide-sources">
          {guide.source.pages.map((p) => (
            <li key={p.url} className="flex flex-wrap items-center gap-x-4">
              <span>
              <a href={p.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-act hover:underline" lang="en">
                {p.title}
              </a>
              {lang === 'zh-Hant' && <span className="text-soft">{t('guide.english')}</span>}
              </span>
              {p.snapshot && (
                <a href={p.snapshot} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-soft underline underline-offset-2">
                  {t('guide.archive')}
                </a>
              )}
            </li>
          ))}
        </ul>
      </Part>
      <StepNav level={level} step="guide" />
    </div>
  )
}
