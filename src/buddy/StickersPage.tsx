/** 「貼紙簿」: a square of manuscript paper for each stage of the path, and a sticker in it once the stage is finished. */
import { LEVELS } from '../data/schema.ts'
import { useLoad } from '../data/index.ts'
import { useT } from '../i18n/index.ts'
import { Name } from '../components/Loc.tsx'
import { PageHeader } from '../components/ui.tsx'
import { Loaded } from '../pages/common.tsx'
import { picturesFor } from './moods.ts'
import { BUILT_IN } from '../data/buddyPictures.ts'
import { refresh, urlOf, type Shown } from './gallery.ts'
import { keepOffline } from './offline.ts'
import { stagesOf } from './stages.ts'
import { turnOf, whichSticker } from './stickers.ts'

async function load() {
  const [own, ...levels] = await Promise.all([refresh(), ...LEVELS.map(async (level) => ({ level, stages: await stagesOf(level) }))])
  const pictures: Shown[] = own.length
    ? (await Promise.all(picturesFor('sticker', own).map(async (p) => ({ id: p.id, src: (await urlOf(p.id)) ?? '', opaque: p.opaque })))).filter((p) => p.src)
    : picturesFor('sticker', BUILT_IN).map((p) => ({ id: p.file, src: `${import.meta.env.BASE_URL}buddy/${p.file}`, opaque: false }))
  void keepOffline().catch(() => {})
  let before = 0
  return {
    pictures,
    levels: levels.map((l) => {
      const from = before
      before += l.stages.length
      return { ...l, from }
    }),
  }
}

export function StickersPage() {
  const t = useT()
  const state = useLoad('stickers', load)
  return (
    <div className="stickers">
      <PageHeader title={t('buddy.stickers')} back="/" />
      <p className="measure text-soft">{t('buddy.stickers.about')}</p>
      <Loaded state={state}>
        {({ pictures, levels }) =>
          levels.map(({ level, stages, from }) => (
            <section key={level} data-testid={`stickers-${level}`}>
              <h2>
                {level}
                <span className="tabular-nums">
                  {stages.filter((s) => s.done).length} / {stages.length}
                </span>
              </h2>
              <ol className="sticker-sheet">
                {stages.map((s, i) => {
                  const p = s.done ? pictures[whichSticker(from + i, pictures.length)] : undefined
                  return (
                    <li key={s.id} data-done={s.done || undefined}>
                      <span className="sr-only">
                        {t('path.stage', { n: i + 1 })} <Name text={s.title} /> {t(s.done ? 'common.done' : 'buddy.stickers.notYet')}
                      </span>
                      {p && <img src={p.src} alt="" className="buddy-picture" data-opaque={p.opaque || undefined} style={turnOf(from + i)} draggable={false} />}
                    </li>
                  )
                })}
              </ol>
            </section>
          ))
        }
      </Loaded>
    </div>
  )
}
