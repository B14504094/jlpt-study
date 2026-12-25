import { Navigate } from 'react-router'
import { loadBuddy } from '../components/Buddy.tsx'
import { useLoad } from '../data/index.ts'
import { importFile } from '../lib/loadFile.ts'
import { useBuddy } from '../store/buddy.ts'
import { Loaded } from './common.tsx'

type Name = 'PicturesPage' | 'StickersPage'

/** 「我的圖片」 and 「貼紙簿」. While the study buddy is off they are not there, and nothing of them is loaded. */
export function BuddyPage({ name }: { name: Name }) {
  return useBuddy((s) => s.on) ? <LoadedPage name={name} /> : <Navigate to="/settings" replace />
}

function LoadedPage({ name }: { name: Name }) {
  // (In an object: a component is a function, which the state would call.)
  const state = useLoad('buddy', () => importFile(loadBuddy).then((m) => ({ Page: m[name] })))
  return <Loaded state={state}>{({ Page }) => <Page />}</Loaded>
}
