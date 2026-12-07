// Set by vite.config.ts at build time; absent under Vitest.
declare const __BUILD_COMMIT__: string | undefined
declare const __BUILD_TIME__: string | undefined

/** Short commit hash of this build ("4dd9597"; "+" after it for a local build with uncommitted changes). */
export const BUILD_COMMIT: string = typeof __BUILD_COMMIT__ === 'string' ? __BUILD_COMMIT__ : 'dev'
/** When this build was made (ISO, UTC). */
export const BUILD_TIME: string = typeof __BUILD_TIME__ === 'string' ? __BUILD_TIME__ : ''

/** "2026-12-07 17:30": an ISO time in Taipei time (UTC+8 all year, no daylight saving). */
export function taipeiTime(iso: string): string {
  const ms = Date.parse(iso)
  if (Number.isNaN(ms)) return ''
  return new Date(ms + 8 * 60 * 60 * 1000).toISOString().slice(0, 16).replace('T', ' ')
}
