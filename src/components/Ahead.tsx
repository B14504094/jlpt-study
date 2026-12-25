import { Fragment, useEffect, useState } from 'react'
import { Link } from 'react-router'
import type { AheadFile, Level } from '../data/schema.ts'
import { useLang, useT } from '../i18n/index.ts'
import { stripFurigana } from '../lib/furigana.ts'
import { importFile } from '../lib/loadFile.ts'
import { JaText } from './Ja.tsx'
import { Name } from './Loc.tsx'

// The notes are one small lazy chunk for all levels, loaded the first time a sentence asks for them.
let loaded: AheadFile | null = null
let loading: Promise<AheadFile> | null = null
function loadAhead(): Promise<AheadFile> {
  loading ??= importFile(() => import('../data/ahead.json')).then((m) => (loaded = m.default as AheadFile))
  loading.catch(() => (loading = null))
  return loading
}

function useAheadFile(): AheadFile | null {
  const [file, setFile] = useState(loaded)
  useEffect(() => {
    if (file) return
    let live = true
    loadAhead()
      .then((f) => live && setFile(f))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [file])
  return file
}

/**
 * A Chinese name that is mostly the pattern itself, without 「」: ない形（〜ないで、〜なければ）. No browser starts a line with
 * 〜 by itself (Safari would cut the pattern instead), so the places after the marks are written out.
 */
function Pattern({ text }: { text: string }) {
  return (
    <span lang="zh-Hant">
      <wbr />
      {text.split(/([／、＋（）])/).map((p, i) => (
        <Fragment key={i}>
          {/[ぁ-ゖ]/.test(p) ? <JaText text={p} narrow="quote" className="text-[1em]" /> : p}
          {/^[／、＋]$/.test(p) && <wbr />}
        </Fragment>
      ))}
    </span>
  )
}

/**
 * A note under a sentence that uses a form or grammar point before the study path teaches it: the words,
 * what they are, and a link to the lesson that teaches them (content/ahead.json, scripts/lib/taught.ts).
 */
export function AheadNotes({ level, ja, className = '' }: { level: Level | undefined; ja: string | readonly string[]; className?: string }) {
  const file = useAheadFile()
  const t = useT()
  const lang = useLang()
  if (!level || !file) return null
  const notes = (typeof ja === 'string' ? [ja] : ja).flatMap((x) => file[level]?.[stripFurigana(x)] ?? [])
  if (notes.length === 0) return null
  return (
    <p className={`text-sm text-soft ${className}`} data-testid="ahead-note">
      <span className="font-semibold">{t('ahead.label')}</span>{' '}
      {notes.map((n, i) => (
        <span key={i}>
          {i > 0 && (lang === 'en' ? '; ' : '；')}
          <JaText text={n.at} narrow />
          {lang === 'en' ? ': ' : '：'}
          {lang === 'en' ? <Name text={n.what} /> : <Pattern text={n.what.zhHant} />}
          {lang === 'en' ? ', ' : '，'}
          <Link to={n.to} className="font-semibold text-act underline underline-offset-2">
            <Name text={n.where} />
          </Link>
        </span>
      ))}
    </p>
  )
}
