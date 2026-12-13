import sys,io
sys.path.insert(0,r'C:\Users\jacky\AppData\Local\Temp\claude\s\776848012360\scratchpad\py')
from edit import edit
edit('src/components/icons.tsx',[("export const ReviewIcon =","""export const FlagIcon = (p: P) => (
  <Svg {...p}>
    <path d="M5 21V4" />
    <path d="M5 4h12l-2.5 4.5L17 13H5" />
  </Svg>
)
export const ReviewIcon =""")])
edit('src/lib/types.ts',[("""  /** Unique within a session. */
  qid: string
""","""  /** Unique within a session. */
  qid: string
  /**
   * The question's lasting id in the judged list (`fill:n5-g-001:2`): two judges passed it with these options
   * (content/judged). Used in reports.
   */
  key?: string
""")])
edit('src/components/Session.tsx',[
("""      {allowSkip && feedback === null && (""","""      <ReportButton key={`report-${q.qid}`} question={reportable(q)} chosen={chosenText(q, selected ?? typed)} />

      {allowSkip && feedback === null && ("""),
])
edit('src/components/Test.tsx',[
("""      )}
    </div>
  )
  const prevNext = (""","""      )}
      <ReportButton key={`report-${q.qid}`} question={reportable(q)} chosen={chosenText(q, saved_)} />
    </div>
  )
  const prevNext = ("""),
])
edit('src/pages/Checkpoint.tsx',[
("""              {(q.kind === 'mc' || q.kind === 'type') && q.explain && <Loc text={q.explain} block className="mt-2 text-sm leading-relaxed" />}
""","""              {(q.kind === 'mc' || q.kind === 'type') && q.explain && <Loc text={q.explain} block className="mt-2 text-sm leading-relaxed" />}
              <ReportButton question={reportable(q)} chosen={chosenText(q, a)} />
"""),
])
edit('src/pages/Skills.tsx',[
("""            {checked && q.explain && <Loc text={q.explain} block className="mt-3 text-sm leading-relaxed" />}
""","""            {checked && q.explain && <Loc text={q.explain} block className="mt-3 text-sm leading-relaxed" />}
            <ReportButton question={reportable(q)} chosen={chosenText(q, answers[i])} />
"""),
("""      {!revealed && <p className="mt-4 rounded-xl""","""      <ReportButton question={reportable(q)} chosen={chosenText(q, selected)} />
      {!revealed && <p className="mt-4 rounded-xl"""),
])
edit('src/pages/Speed.tsx',[
("""              {t('practice.skip')}
            </Button>
          </div>
""","""              {t('practice.skip')}
            </Button>
          </div>
          <ReportButton key={index} question={reportableSpeed(item)} />
"""),
("""      const k = keys.current
""","""      // Writing the note of a report is not answering.
      if (e.target instanceof Element && e.target.closest('textarea, input')) return
      const k = keys.current
"""),
])
edit('src/pages/Settings.tsx',[
("""      <SectionTitle>{t('build.title')}</SectionTitle>""","""      <SectionTitle>{t('settings.reports')}</SectionTitle>
      <Card>
        <p className="text-sm text-slate-600 dark:text-slate-300">{t('settings.reports.desc')}</p>
        <p className="mt-1 text-sm font-medium" data-testid="reports-count">
          {reports.length ? t('settings.reports.count', { n: reports.length }) : t('settings.reports.none')}
        </p>
        <Button
          variant="secondary"
          className="mt-3"
          disabled={!reports.length}
          data-testid="export-reports"
          onClick={() => downloadJson(reportsFile(reports), `jlpt-study-reports-${dayKey()}.json`)}
        >
          {t('settings.reports.export')}
        </Button>
      </Card>

      <SectionTitle>{t('build.title')}</SectionTitle>"""),
("""  const persistence = usePersistence((x) => x.status)
""","""  const persistence = usePersistence((x) => x.status)
  const reports = useReports((x) => x.reports)
"""),
("import { downloadExport, parseExport } from '../lib/backup.ts'\n","import { downloadExport, downloadJson, parseExport } from '../lib/backup.ts'\nimport { reportsFile, useReports } from '../lib/reports.ts'\n"),
])
edit('src/lib/backup.ts',[
("""  const data = buildExport(progress, settings, new Date(), cleanDrill(useDrill.getState()))
  const url""","""  downloadJson(buildExport(progress, settings, new Date(), cleanDrill(useDrill.getState())), `jlpt-study-progress-${fileDay}.json`)
}

/** Save some data as a JSON file download. */
export function downloadJson(data: unknown, name: string) {
  const url"""),
("  a.download = `jlpt-study-progress-${fileDay}.json`\n","  a.download = name\n"),
])
edit('src/i18n/en.json',[('  "settings.data": "Your progress",\n','''  "report.open": "Report this question",
  "report.note": "What looks wrong? (optional)",
  "report.placeholder": "For example: another option also fits",
  "report.send": "Save report",
  "report.cancel": "Cancel",
  "report.done": "Report saved. Export it from Settings.",
  "settings.reports": "Reported questions",
  "settings.reports.desc": "Questions you reported as unclear are kept on this device. Export them as a file and send it to whoever looks after this site.",
  "settings.reports.none": "No reports yet.",
  "settings.reports.count": "{n} {n:report|reports}",
  "settings.reports.export": "Export reports",
  "settings.data": "Your progress",
''')])
edit('src/i18n/zh-Hant.json',[('  "settings.data": "學習進度",\n','''  "report.open": "回報此題",
  "report.note": "哪裡有問題？（可不填）",
  "report.placeholder": "例如：另一個選項也說得通",
  "report.send": "儲存回報",
  "report.cancel": "取消",
  "report.done": "已儲存回報，可在『設定』匯出。",
  "settings.reports": "回報的題目",
  "settings.reports.desc": "你回報的題目會存在這台裝置上。可以匯出成檔案，再傳給負責這個網站的人。",
  "settings.reports.none": "目前沒有回報。",
  "settings.reports.count": "{n} 題",
  "settings.reports.export": "匯出回報",
  "settings.data": "學習進度",
''')])
def imp(p,line,before):
    edit(p,[(before,line+before)])
for p in ['src/components/Session.tsx','src/components/Test.tsx']:
    s=io.open(p,encoding='utf-8',newline='').read()
    first=[l for l in s.splitlines() if l.startswith('import') and "'../lib/" in l][0]
    edit(p,[(first+'\n',first+"\nimport { chosenText, reportable } from '../lib/reports.ts'\nimport { ReportButton } from './report.tsx'\n")])
for p,names in [('src/pages/Checkpoint.tsx','chosenText, reportable'),('src/pages/Skills.tsx','chosenText, reportable'),('src/pages/Speed.tsx','reportableSpeed')]:
    s=io.open(p,encoding='utf-8',newline='').read()
    first=[l for l in s.splitlines() if l.startswith('import') and "'../lib/" in l][0]
    edit(p,[(first+'\n',first+f"\nimport {{ {names} }} from '../lib/reports.ts'\nimport {{ ReportButton }} from '../components/report.tsx'\n")])
