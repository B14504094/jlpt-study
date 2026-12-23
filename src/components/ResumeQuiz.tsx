import { Link } from 'react-router'
import { num, useT } from '../i18n/index.ts'
import { useQuizRuns, type QuizRun } from '../store/quizRuns.ts'
import { Button, Chip, ProgressBar, btn } from './ui.tsx'

/** One unfinished quiz: how far it is, and buttons to go on or give it up. */
export function UnfinishedQuiz({ run }: { run: QuizRun }) {
  const t = useT()
  const remove = useQuizRuns((s) => s.remove)
  const over = run.mode === 'practice' && run.total !== null && run.answered >= run.total
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2" data-testid="unfinished-quiz">
      <div className="min-w-0 flex-1 basis-48">
        <p className="flex flex-wrap items-center gap-2 text-sm text-soft">
          <span className="tabular-nums" data-testid="resume-progress">
            {run.total === null ? t('quiz.resume.answered', { n: num(run.answered) }) : t('quiz.resume.progress', { a: num(run.answered), b: num(run.total) })}
          </span>
          <Chip>{t(run.mode === 'test' ? 'quiz.mode.test' : 'quiz.mode.practice')}</Chip>
          {run.retry && <Chip>{t('quiz.resume.retry')}</Chip>}
        </p>
        {run.total !== null && <ProgressBar value={run.answered} max={run.total} className="mt-2" />}
      </div>
      <div className="flex gap-2">
        {/* Not the main button: that is the next lesson on Home, and Start in the builder. */}
        <Link to={run.path} state={{ resume: true }} className={btn('secondary')} data-testid="resume-quiz">
          {t(over ? 'quiz.resume.results' : 'quiz.resume.go')}
        </Link>
        <Button
          variant="ghost"
          data-testid="discard-quiz"
          onClick={() => {
            if (window.confirm(t('quiz.resume.confirm'))) remove(run.id)
          }}
        >
          {t('quiz.resume.discard')}
        </Button>
      </div>
    </div>
  )
}

/** Home: the custom quiz that was left last. */
export function ResumeQuizCard() {
  const t = useT()
  const runs = useQuizRuns((s) => s.runs)
  if (!runs.length) return null
  return (
    <section className="home-resume" data-testid="resume-card">
      <h2 className="font-semibold">{t('quiz.resume.title')}</h2>
      <UnfinishedQuiz run={runs[0]} />
      {runs.length > 1 && (
        <Link to="/quiz" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-act hover:underline" data-testid="resume-more">
          {t('quiz.resume.more', { n: runs.length })}
        </Link>
      )}
    </section>
  )
}
