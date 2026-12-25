/** 「我的圖片」: the learner's own pictures for the study buddy. They stay in this browser. */
import { useEffect, useId, useRef, useState } from 'react'
import { useT, type Key } from '../i18n/index.ts'
import { downloadJson } from '../lib/backup.ts'
import { requestPersistence } from '../lib/persist.ts'
import { dayKey } from '../lib/srs.ts'
import { Button, Fold, PageHeader, Toggle } from '../components/ui.tsx'
import { pack, unpack } from './box.ts'
import { forget, refresh, urlOf, useGallery } from './gallery.ts'
import { MOODS, type Mood } from './moods.ts'
import { keepOffline } from './offline.ts'
import { PictureError, readPicture, type Draft, type Made } from './picture.ts'
import { changeMoods, deleteAll, deletePicture, fileOf, savePictures, ShelfError, type FullPicture, type Picture } from './shelf.ts'

/** What went wrong, in the learner's words. */
const whyNot = (e: unknown): Key => (e instanceof PictureError ? `buddy.error.${e.why}` : `buddy.error.${e instanceof ShelfError ? e.why : 'unreadable'}`)
const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('')

interface Note {
  ok: boolean
  text: string
}

export function PicturesPage() {
  const t = useT()
  const all = useGallery((s) => s.all)
  const [files, setFiles] = useState<{ queue: File[]; n: number; of: number }>({ queue: [], n: 0, of: 0 })
  const [draft, setDraft] = useState<Draft>()
  const [notes, setNotes] = useState<Note[]>([])
  const picker = useRef<HTMLInputElement>(null)
  const boxPicker = useRef<HTMLInputElement>(null)
  const tell = (ok: boolean, text: string) => setNotes((x) => [...x, { ok, text }])

  useEffect(() => {
    refresh().catch((e: unknown) => {
      useGallery.setState({ all: [] })
      tell(false, t(whyNot(e)))
    })
    void keepOffline().catch(() => {})
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // One picture after the other: the next one is read when its turn comes.
  const file = files.queue[0]
  const next = () => {
    setDraft(undefined)
    setFiles((f) => ({ ...f, queue: f.queue.slice(1), n: f.n + 1 }))
  }
  useEffect(() => {
    if (!file) return
    let gone = false
    readPicture(file).then(
      (d) => !gone && setDraft(d),
      (e: unknown) => {
        if (gone) return
        tell(false, `${file.name}${t('quiz.sep')}${t(whyNot(e))}`)
        next()
      },
    )
    return () => {
      gone = true
    }
  }, [file]) // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (made: Made, moods: Mood[]) => {
    try {
      await savePictures([{ ...made, id: newId(), moods, added: Date.now() }])
      await refresh()
      void requestPersistence()
      next()
    } catch (e) {
      setNotes([{ ok: false, text: t(whyNot(e)) }])
    }
  }

  const importBox = async (f: File) => {
    setNotes([])
    try {
      const found = unpack(await f.text())
      if (!found) return tell(false, t('buddy.import.bad'))
      // What says it is a picture has to be one.
      const good: FullPicture[] = []
      for (const p of found)
        if (await opens(p)) good.push(p)
      if (good.length) {
        await savePictures(good)
        forget(...good.map((p) => p.id))
        await refresh()
        void requestPersistence()
      }
      tell(good.length > 0, t(good.length ? 'buddy.import.ok' : 'buddy.import.bad', { n: good.length }))
    } catch (e) {
      tell(false, t(whyNot(e)))
    }
  }
  const exportBox = async () => {
    setNotes([])
    try {
      const full = await Promise.all((all ?? []).map(async (p) => ({ ...p, ...(await fileOf(p.id))! })))
      downloadJson(pack(full.filter((p) => p.data)), `jlpt-study-pictures-${dayKey()}.json`)
    } catch (e) {
      tell(false, t(whyNot(e)))
    }
  }
  const removeAll = async () => {
    if (!all || !window.confirm(t('buddy.deleteAll.confirm', { n: all.length }))) return
    setNotes([])
    try {
      await deleteAll()
      forget(...all.map((p) => p.id))
      await refresh()
    } catch (e) {
      tell(false, t(whyNot(e)))
    }
  }

  return (
    <div className="pictures">
      <PageHeader title={t('buddy.pictures')} back="/settings" />
      <p className="measure text-soft">{t('buddy.pictures.private')}</p>
      {notes.length > 0 && (
        <div role="status" className="mt-3 grid gap-1" data-testid="pictures-note">
          {notes.map((n, i) => (
            <p key={i} className={`measure font-medium ${n.ok ? 'text-act' : 'text-ink'}`}>
              {n.text}
            </p>
          ))}
        </div>
      )}
      {file ? (
        draft && <DraftForm key={files.n} draft={draft} at={files.of > 1 ? t('buddy.draft.n', { n: files.n, m: files.of }) : undefined} onSave={save} onLeave={next} />
      ) : (
        <div className="actions">
          <Button onClick={() => picker.current?.click()} data-testid="pictures-add">
            {t('buddy.pictures.add')}
          </Button>
        </div>
      )}
      <input
        ref={picker}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        data-testid="pictures-input"
        onChange={(e) => {
          const chosen = [...(e.target.files ?? [])]
          e.target.value = ''
          if (!chosen.length) return
          setNotes([])
          setFiles({ queue: chosen, n: 1, of: chosen.length })
        }}
      />
      {!file && all && (
        <>
          {all.length > 0 && (
            <div className="mt-8" data-testid="pictures-list">
              {all.map((p) => (
                <PictureRow key={p.id} picture={p} onError={(e) => setNotes([{ ok: false, text: t(whyNot(e)) }])} />
              ))}
            </div>
          )}
          <div className="actions">
            {all.length > 0 && (
              <Button variant="secondary" onClick={() => void exportBox()} data-testid="pictures-export">
                {t('buddy.export')}
              </Button>
            )}
            <Button variant="secondary" onClick={() => boxPicker.current?.click()} data-testid="pictures-import">
              {t('buddy.import')}
            </Button>
            {all.length > 0 && (
              <Button variant="danger" onClick={() => void removeAll()} data-testid="pictures-delete-all">
                {t('buddy.deleteAll')}
              </Button>
            )}
          </div>
          <input
            ref={boxPicker}
            type="file"
            accept="application/json,.json"
            className="hidden"
            data-testid="pictures-import-input"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void importBox(f)
            }}
          />
        </>
      )}
    </div>
  )
}

/** Whether the browser can show it, at the size it says. */
async function opens(p: FullPicture): Promise<boolean> {
  const src = URL.createObjectURL(new Blob([p.data], { type: p.type }))
  try {
    const img = new Image()
    img.src = src
    await img.decode()
    return img.naturalWidth === p.w && img.naturalHeight === p.h
  } catch {
    return false
  } finally {
    URL.revokeObjectURL(src)
  }
}

/** The moments a picture is for: one or more. */
function Moods({ value, onChange }: { value: readonly Mood[]; onChange: (m: Mood[]) => void }) {
  const t = useT()
  const id = useId()
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="field-label">
        {t('buddy.moods')}
      </p>
      <div className="mood-chips">
        {MOODS.map((m) => (
          <button key={m} type="button" aria-pressed={value.includes(m)} onClick={() => onChange(MOODS.filter((x) => (x === m ? !value.includes(m) : value.includes(x))))} data-testid={`mood-${m}`}>
            {t(`buddy.mood.${m}`)}
          </button>
        ))}
      </div>
    </div>
  )
}

function DraftForm({ draft, at, onSave, onLeave }: { draft: Draft; at?: string; onSave: (made: Made, moods: Mood[]) => Promise<void>; onLeave: () => void }) {
  const t = useT()
  const [cut, setCut] = useState(!!draft.cut && draft.onWhite)
  const [moods, setMoods] = useState<Mood[]>([])
  const [busy, setBusy] = useState(false)
  const made = (cut && draft.cut) || draft.whole
  const [src, setSrc] = useState('')
  useEffect(() => {
    const url = URL.createObjectURL(new Blob([made.data], { type: made.type }))
    setSrc(url)
    return () => URL.revokeObjectURL(url)
  }, [made])
  return (
    <section className="mt-6" data-testid="picture-draft" data-size={`${made.w}x${made.h}`}>
      {at && <p className="mb-2 text-soft">{at}</p>}
      {/* On light and on dark paper: what was cut away shows on one of them. */}
      <div className="picture-looks">
        {(['light', 'dark'] as const).map((paper) => (
          <div key={paper} data-paper={paper}>
            {src && <img src={src} alt="" className="buddy-picture" data-opaque={made.opaque || undefined} />}
          </div>
        ))}
      </div>
      {draft.cut && (
        <div className="set-row">
          <div className="min-w-0 flex-1">{t('buddy.white')}</div>
          <Toggle checked={cut} onChange={setCut} label={t('buddy.white')} />
        </div>
      )}
      <Moods value={moods} onChange={setMoods} />
      <div className="actions">
        <Button
          disabled={!moods.length || busy}
          onClick={() => {
            setBusy(true)
            void onSave(made, moods).finally(() => setBusy(false))
          }}
          data-testid="picture-save"
        >
          {t('buddy.save')}
        </Button>
        <Button variant="secondary" onClick={onLeave} data-testid="picture-leave">
          {t('buddy.leave')}
        </Button>
      </div>
    </section>
  )
}

function PictureRow({ picture, onError }: { picture: Picture; onError: (e: unknown) => void }) {
  const t = useT()
  const [src, setSrc] = useState('')
  useEffect(() => {
    let gone = false
    urlOf(picture.id).then(
      (u) => !gone && setSrc(u ?? ''),
      () => {},
    )
    return () => {
      gone = true
    }
  }, [picture])
  const change = (work: Promise<unknown>) => void work.then(refresh).catch(onError)
  return (
    <Fold
      testid="picture"
      title={
        <span className="picture-row">
          <span className="picture-thumb">{src && <img src={src} alt="" className="buddy-picture" data-opaque={picture.opaque || undefined} />}</span>
          <span>{picture.moods.map((m) => t(`buddy.mood.${m}`)).join(t('buddy.and'))}</span>
        </span>
      }
    >
      {/* (The last one stays: a picture without a moment would never be shown.) */}
      <Moods value={picture.moods} onChange={(m) => m.length > 0 && change(changeMoods(picture, m))} />
      <Button
        variant="danger"
        className="mt-4"
        onClick={() => {
          if (!window.confirm(t('buddy.delete.confirm'))) return
          change(deletePicture(picture.id).then(() => forget(picture.id)))
        }}
        data-testid="picture-delete"
      >
        {t('buddy.delete')}
      </Button>
    </Fold>
  )
}
