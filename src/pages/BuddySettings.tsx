import { useNavigate } from 'react-router'
import { ListRow, Part, Segmented, Toggle } from '../components/ui.tsx'
import { BUILT_IN } from '../data/buddyPictures.ts'
import { useT } from '../i18n/index.ts'
import { setBuddy, useBuddy } from '../store/buddy.ts'
import { Row } from './Settings.tsx'

/** The study buddy: one switch for all of it. */
export function BuddySettings() {
  const t = useT()
  const navigate = useNavigate()
  const { on, lively, pictures } = useBuddy()
  const mode = lively ? 'lively' : 'quiet'
  return (
    <Part title={t('buddy.title')} data-testid="buddy-settings">
      <Row title={t('buddy.on')} desc={t('buddy.on.desc')}>
        <Toggle
          checked={on}
          label={t('buddy.title')}
          onChange={(v) => {
            setBuddy(v)
            // Without a picture there is nobody to show yet.
            if (v && pictures + BUILT_IN.length === 0) void navigate('/settings/pictures')
          }}
        />
      </Row>
      {on && (
        <>
          <Row title={t('buddy.mode')} desc={t(`buddy.mode.${mode}.desc`)}>
            <Segmented<'quiet' | 'lively'>
              label={t('buddy.mode')}
              value={mode}
              onChange={(v) => useBuddy.setState({ lively: v === 'lively' })}
              options={[
                { value: 'quiet', label: t('buddy.mode.quiet') },
                { value: 'lively', label: t('buddy.mode.lively') },
              ]}
            />
          </Row>
          <ListRow to="/settings/pictures" right={<span className="text-soft">{pictures ? t('buddy.pictures.count', { n: pictures }) : t('buddy.pictures.none')}</span>} data-testid="to-pictures">
            {t('buddy.pictures')}
          </ListRow>
          <ListRow to="/stickers" data-testid="to-stickers">
            {t('buddy.stickers')}
          </ListRow>
        </>
      )}
    </Part>
  )
}
