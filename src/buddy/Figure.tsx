/** The buddy itself: a small sticker on the paper. A press turns it over, and the back puts it away. */
import { useEffect, useRef, useState } from 'react'
import type { Moment, Said } from '../components/Buddy.tsx'
import { useT } from '../i18n/index.ts'
import { setBuddy, useBuddy } from '../store/buddy.ts'
import { pictureFor, type Shown } from './gallery.ts'
import type { Mood } from './moods.ts'
import { keepOffline } from './offline.ts'
import { sceneOf, type Scene } from './scene.ts'

export function Buddy({ moment, say }: { moment: Moment; say?: (what: Said) => void }) {
  const t = useT()
  const [now, setNow] = useState<Shown & { mood: Mood }>()
  const [turned, setTurned] = useState(0)
  const box = useRef<HTMLSpanElement>(null)
  // Another picture was added, or this one deleted, in another tab.
  const pictures = useBuddy((s) => s.pictures)
  const key = JSON.stringify(moment)
  // What it shows is found once for a moment: a round counts once, however often its picture changes.
  const found = useRef<{ key: string; scene: Promise<Scene> }>(undefined)
  useEffect(() => {
    if (found.current?.key !== key) found.current = { key, scene: sceneOf(moment) }
    const { scene: soon } = found.current
    let gone = false
    void (async () => {
      const scene = await soon
      const picture = await pictureFor(scene.mood)
      if (gone || !picture) return
      setNow({ ...picture, mood: scene.mood })
      if (scene.says) say?.(scene.says)
      scene.shown?.()
      await keepOffline()
    })().catch(() => {
      // Decoration: what does not load is not missed.
    })
    return () => {
      gone = true
    }
  }, [key, pictures]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!turned) return
    const back = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setTurned(0)
    }
    const kinds = ['pointerdown', 'focusin', 'keydown']
    for (const k of kinds) document.addEventListener(k, back)
    return () => {
      for (const k of kinds) document.removeEventListener(k, back)
    }
  }, [turned])

  const putAway = () => {
    // (Not the second half of a double press.)
    if (Date.now() - turned < 350) return
    const main = box.current?.closest('main')
    setBuddy(false)
    // The keyboard goes on with the page.
    requestAnimationFrame(() => main?.querySelector<HTMLElement>('.stage-next button, .home-go, .actions a, .actions button, .bg-act')?.focus({ preventScroll: true }))
  }
  if (!now) return null
  return (
    <span ref={box} className="buddy" data-testid="buddy" data-mood={now.mood} data-picture={now.id}>
      {turned ? (
        <button type="button" autoFocus onClick={putAway} className="buddy-back" data-testid="buddy-away">
          {t('buddy.away')}
        </button>
      ) : (
        <button type="button" aria-label={t('buddy.title')} onClick={() => setTurned(Date.now())} className="buddy-front">
          <img src={now.src} alt="" className="buddy-picture" data-opaque={now.opaque || undefined} draggable={false} />
        </button>
      )}
    </span>
  )
}
