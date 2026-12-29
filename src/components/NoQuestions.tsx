import { Link } from 'react-router'
import { useT } from '../i18n/index.ts'
import { useSettings } from '../store/settings.ts'
import { EmptyState, btn } from './ui.tsx'

/** A practice with nothing to ask. Where the switches of Settings decide what is asked, they are why, and the way there is given. */
export function NoQuestions({ back, switchable }: { back: string; switchable: boolean }) {
  const t = useT()
  const off = useSettings((s) => s.typeScope === 'jlpt' || s.offTypes.length > 0)
  if (switchable && off)
    return (
      <EmptyState
        data-testid="types-off"
        action={
          <div className="flex w-full flex-wrap gap-3">
            <Link to="/settings" className={btn('primary')}>
              {t('practice.typesOff.settings')}
            </Link>
            <Link to={back} className={btn('secondary')}>
              {t('common.back')}
            </Link>
          </div>
        }
      >
        {t('practice.typesOff')}
      </EmptyState>
    )
  return (
    <EmptyState
      action={
        <Link to={back} className={btn('primary')}>
          {t('common.back')}
        </Link>
      }
    >
      {t('practice.empty')}
    </EmptyState>
  )
}
