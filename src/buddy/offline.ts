/** The buddy's own code, for a visit without a connection: it is saved once the buddy is used, and gone when it is off. */
import { BUDDY_CACHE, useBuddy } from '../store/buddy.ts'

export async function keepOffline(): Promise<void> {
  if (!('caches' in globalThis) || !(await navigator.serviceWorker?.getRegistration())) return
  const cache = await caches.open(BUDDY_CACHE)
  const me = import.meta.url
  if (!(await cache.match(me))) await cache.add(me)
  // An update brings a new file (scripts/vite-offline.ts); the last few stay, as another tab may still be the old version.
  const old = (await cache.keys()).filter((r) => r.url.endsWith('.js') && r.url !== me)
  await Promise.all(old.slice(0, -2).map((r) => cache.delete(r)))
  // Switched off in the meantime.
  if (!useBuddy.getState().on) await caches.delete(BUDDY_CACHE)
}
